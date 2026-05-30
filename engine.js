import { solveTOPSIS, solveCOPRAS, solveSAW } from './mcdm.js';

export class JobShopSimulation {
    constructor(config) {
        this.machines = config.machines; // [{id, name, maintenance: [{start, duration}]}]
        this.jobTypes = config.jobTypes; // [{id, name, demand, batchSize, dueDate, priority, operations: [{name, feasibleMachines: {machineId: {processTime, setupTime}}]}]
        this.simDuration = config.simDuration; // in hours
        this.timeUnit = config.timeUnit || 'mins'; // 'mins', 'hours'
        this.workerProductivity = config.workerProductivity || 1.0; // scales process time (actual_time = process_time / prod)
        this.wastageRate = config.wastageRate || 0.0; // percentage of jobs that need to be reprocessed

        this.currentTime = 0;
        this.eventQueue = [];
        this.ganttLog = [];
        this.machineStates = {}; // machineId -> { status: 'idle'|'setup'|'busy'|'maintenance', currentJob: null, lastJobType: null, freeAt: 0 }
        
        // Priority Rule configurations
        this.priorityRule = config.priorityRule || 'SPT'; // 'SPT', 'EDD', 'MST', 'CR', 'CDR1', 'MCDM' etc.
        this.customCDR = config.customCDR || ''; // User-defined math expression
        this.mcdmMethod = config.mcdmMethod || 'TOPSIS'; // 'TOPSIS', 'COPRAS', 'SAW'
        this.topsisNorm = config.topsisNorm || 'vector';
        this.mcdmWeights = config.mcdmWeights || [0.10, 0.26, 0.15, 0.04, 0.45]; // [PT, DD, RO, ST, SL]
        this.mcdmCriteria = config.mcdmCriteria || {
            PT: { enabled: true, weight: 0.4, type: "cost" },
            ST: { enabled: false, weight: 0.1, type: "cost" },
            DD: { enabled: true, weight: 0.3, type: "cost" },
            RO: { enabled: false, weight: 0.1, type: "cost" },
            SL: { enabled: true, weight: 0.3, type: "benefit" },
            RW: { enabled: false, weight: 0.1, type: "cost" }
        };
        this.machineAssignmentRule = config.machineAssignmentRule || 'LQL'; // 'LQL', 'FA', 'SPT'
    }

    run() {
        this.currentTime = 0;
        this.eventQueue = [];
        this.ganttLog = [];
        this.machineStates = {};
        this.simulatedJobInstances = []; // track all job instances for detailed reporting
        
        // Initialize machines
        this.machines.forEach(m => {
            this.machineStates[m.id] = {
                status: 'idle',
                currentJob: null,
                lastJobType: null,
                freeAt: 0,
                queue: [], // waiting job operations
                maintenanceDueQueue: [], // pending maintenance events
                totalBusyTime: 0,
                totalSetupTime: 0,
                totalMaintenanceTime: 0,
                totalIdleTime: 0,
                totalQueueTime: 0, // aggregate queue wait time
                operationsProcessed: 0 // number of operations processed
            };
            
            // Add maintenance events
            if (m.maintenance) {
                m.maintenance.forEach((maint, idx) => {
                    this.addEvent({
                        time: maint.start,
                        type: 'MAINTENANCE_START',
                        machineId: m.id,
                        duration: maint.duration,
                        id: `maint_${m.id}_${idx}`
                    });
                });
            }
        });

        // Initialize jobs and operations
        let jobInstanceCounter = 1;
        this.jobTypes.forEach(jt => {
            // Account for wastage in starting demand: starting = demand / (1 - wastageRate)
            const adjustedDemand = Math.ceil(jt.demand / (1 - this.wastageRate));
            const batchSize = jt.batchSize || 1;
            const numBatches = Math.ceil(adjustedDemand / batchSize);

            for (let b = 1; b <= numBatches; b++) {
                const actualBatchSize = Math.min(batchSize, adjustedDemand - (b - 1) * batchSize);
                const jobInstance = {
                    id: `J_${jt.name}_B${b}_${jobInstanceCounter++}`,
                    jobType: jt,
                    batchId: b,
                    actualBatchSize: actualBatchSize,
                    currentOpIndex: 0,
                    arrivalTime: 0,
                    startTime: null,
                    endTime: null,
                    tardiness: 0,
                    flowTime: 0,
                    totalValueAdd: 0,
                    totalNonValueAdd: 0,
                    totalQueueTime: 0
                };
                
                this.simulatedJobInstances.push(jobInstance);

                // Add to routing system
                this.routeJobToNextMachine(jobInstance);
            }
        });

        // Main event loop
        let safetyCounter = 0;
        const maxEvents = 100000;
        
        // Initial scheduling trigger
        this.machines.forEach(m => {
            this.processMachineQueue(m.id);
        });

        while (this.eventQueue.length > 0 && this.currentTime < this.simDuration && safetyCounter < maxEvents) {
            safetyCounter++;
            // Sort event queue by time
            this.eventQueue.sort((a, b) => a.time - b.time || this.getEventPriority(a) - this.getEventPriority(b));
            
            const event = this.eventQueue.shift();
            this.currentTime = event.time;

            if (this.currentTime >= this.simDuration) break;

            this.handleEvent(event);
        }

        // Calculate final stats
        return this.calculateMetrics();
    }

    getEventPriority(event) {
        // Handle events at same time: completions / releases first, then starts
        switch (event.type) {
            case 'MAINTENANCE_END': return 1;
            case 'SETUP_END': return 2;
            case 'PROCESS_END': return 3;
            case 'MAINTENANCE_START': return 4;
            default: return 5;
        }
    }

    addEvent(event) {
        this.eventQueue.push(event);
    }

    routeJobToNextMachine(job) {
        const jt = job.jobType;
        if (job.currentOpIndex >= jt.operations.length) {
            // Job completed!
            job.endTime = this.currentTime;
            job.flowTime = job.endTime - job.arrivalTime;
            const dueDate = jt.dueDate || this.simDuration;
            job.tardiness = Math.max(0, job.endTime - dueDate);
            return;
        }

        const op = jt.operations[job.currentOpIndex];
        const feasibleMachineIds = Object.keys(op.feasibleMachines);
        
        if (feasibleMachineIds.length === 0) {
            console.error(`Operation ${op.name} for job ${jt.name} has no feasible machines!`);
            return;
        }

        let selectedMachineId = feasibleMachineIds[0];

        // Machine Assignment (Routing Rules)
        if (feasibleMachineIds.length > 1) {
            if (this.machineAssignmentRule === 'LQL') {
                // Least Queue Length based on processing times of jobs in queue
                let minQueueTime = Infinity;
                feasibleMachineIds.forEach(mId => {
                    const state = this.machineStates[mId];
                    let qTime = 0;
                    
                    // Sum up remaining processing times in queue
                    state.queue.forEach(qJob => {
                        const qOp = qJob.jobType.operations[qJob.currentOpIndex];
                        const qMachineDetails = qOp.feasibleMachines[mId];
                        const basePT = qMachineDetails ? qMachineDetails.processTime : 0;
                        qTime += (basePT * qJob.actualBatchSize) / this.workerProductivity;
                    });

                    // Add remaining busy time of the current job on machine
                    if (state.status === 'busy' || state.status === 'setup') {
                        qTime += Math.max(0, state.freeAt - this.currentTime);
                    }

                    if (qTime < minQueueTime) {
                        minQueueTime = qTime;
                        selectedMachineId = mId;
                    }
                });
            } else if (this.machineAssignmentRule === 'SPT') {
                // Shortest processing time on feasible machines
                let minPT = Infinity;
                feasibleMachineIds.forEach(mId => {
                    const pt = op.feasibleMachines[mId].processTime;
                    if (pt < minPT) {
                        minPT = pt;
                        selectedMachineId = mId;
                    }
                });
            } else {
                // First Available or Idle Machine
                let idleMachine = feasibleMachineIds.find(mId => this.machineStates[mId].status === 'idle');
                if (idleMachine) {
                    selectedMachineId = idleMachine;
                } else {
                    // fall back to least jobs in queue
                    let minJobs = Infinity;
                    feasibleMachineIds.forEach(mId => {
                        const count = this.machineStates[mId].queue.length;
                        if (count < minJobs) {
                            minJobs = count;
                            selectedMachineId = mId;
                        }
                    });
                }
            }
        }

        // Add job to machine queue
        job.queueStartTime = this.currentTime;
        this.machineStates[selectedMachineId].queue.push(job);
        
        // Trigger queue processing
        this.processMachineQueue(selectedMachineId);
    }

    processMachineQueue(machineId) {
        const state = this.machineStates[machineId];
        if (state.status !== 'idle' || state.queue.length === 0) return;

        // Apply prioritisation rule to select next job in queue
        const selectedJobIndex = this.selectNextJobIndex(machineId);
        const job = state.queue.splice(selectedJobIndex, 1)[0];

        // Accumulate queue/waiting time
        if (job.queueStartTime !== undefined) {
            const qTime = this.currentTime - job.queueStartTime;
            job.totalQueueTime = (job.totalQueueTime || 0) + qTime;
            state.totalQueueTime = (state.totalQueueTime || 0) + qTime;
        }
        state.operationsProcessed = (state.operationsProcessed || 0) + 1;

        // Start processing this job on machine
        if (job.startTime === null) {
            job.startTime = this.currentTime;
        }

        const op = job.jobType.operations[job.currentOpIndex];
        const machineDetails = op.feasibleMachines[machineId];
        const baseProcessTime = machineDetails.processTime;
        const baseSetupTime = machineDetails.setupTime || 0;

        // Setup time logic (Per Unit * Batch Size)
        let setupDuration = 0;
        const needsSetup = state.lastJobType !== job.jobType.id;
        if (needsSetup) {
            setupDuration = baseSetupTime * job.actualBatchSize;
        }

        // Adjust processing time for productivity
        const processDuration = (baseProcessTime * job.actualBatchSize) / this.workerProductivity;

        if (setupDuration > 0) {
            state.status = 'setup';
            state.currentJob = job;
            state.freeAt = this.currentTime + setupDuration;
            state.totalSetupTime += setupDuration;
            job.totalNonValueAdd += setupDuration;

            // Log setup start
            this.ganttLog.push({
                resourceId: machineId,
                jobId: job.id,
                jobName: job.jobType.name,
                batchId: job.batchId,
                opName: `Setup: ${op.name}`,
                start: this.currentTime,
                end: state.freeAt,
                type: 'setup'
            });

            this.addEvent({
                time: state.freeAt,
                type: 'SETUP_END',
                machineId: machineId,
                job: job,
                processDuration: processDuration
            });
        } else {
            this.startProcessingJob(machineId, job, processDuration);
        }
    }

    startProcessingJob(machineId, job, processDuration) {
        const state = this.machineStates[machineId];
        const op = job.jobType.operations[job.currentOpIndex];
        
        state.status = 'busy';
        state.currentJob = job;
        state.freeAt = this.currentTime + processDuration;
        state.totalBusyTime += processDuration;
        job.totalValueAdd += processDuration;

        // Log process start
        this.ganttLog.push({
            resourceId: machineId,
            jobId: job.id,
            jobName: job.jobType.name,
            batchId: job.batchId,
            opName: op.name,
            start: this.currentTime,
            end: state.freeAt,
            type: 'process'
        });

        this.addEvent({
            time: state.freeAt,
            type: 'PROCESS_END',
            machineId: machineId,
            job: job
        });
    }

    selectNextJobIndex(machineId) {
        const queue = this.machineStates[machineId].queue;
        if (queue.length === 1) return 0;

        // Standard Priority Rules
        if (this.priorityRule === 'FCFS') {
            return 0; // first come first served
        }

        const scores = queue.map((job, idx) => {
            const op = job.jobType.operations[job.currentOpIndex];
            const machDetails = op.feasibleMachines[machineId];
            const pt = (machDetails.processTime * job.actualBatchSize) / this.workerProductivity;
            const st = machDetails.setupTime || 0;
            const dd = job.jobType.dueDate || this.simDuration;
            const remainingOps = job.jobType.operations.length - job.currentOpIndex;
            
            // Calculate remaining work content (LWR)
            let remainingWork = 0;
            for (let i = job.currentOpIndex; i < job.jobType.operations.length; i++) {
                const o = job.jobType.operations[i];
                // Average process time on feasible machines
                const mIds = Object.keys(o.feasibleMachines);
                let avgPt = 0;
                mIds.forEach(mId => { avgPt += o.feasibleMachines[mId].processTime; });
                remainingWork += (avgPt / (mIds.length || 1));
            }
            remainingWork = (remainingWork * job.actualBatchSize) / this.workerProductivity;

            const slack = Math.max(0, dd - this.currentTime - remainingWork);
            const slackPerOp = remainingOps > 0 ? slack / remainingOps : slack;
            const cr = remainingWork > 0 ? (dd - this.currentTime) / remainingWork : 1.0;

            // Single rules
            if (this.priorityRule === 'SPT') return { idx, score: pt };
            if (this.priorityRule === 'LPT') return { idx, score: -pt };
            if (this.priorityRule === 'EDD') return { idx, score: dd };
            if (this.priorityRule === 'MST') return { idx, score: slack };
            if (this.priorityRule === 'CR') return { idx, score: cr };
            
            // Composite Dispatching Rules (CDRs) from research paper
            if (this.priorityRule === 'C1') return { idx, score: 2*pt + remainingWork + dd }; 
            if (this.priorityRule === 'C2') return { idx, score: 2*pt + remainingWork + slack };
            if (this.priorityRule === 'C3') return { idx, score: pt + remainingWork + slack };
            if (this.priorityRule === 'C4') return { idx, score: 2*pt + remainingWork + dd };
            if (this.priorityRule === 'C5') {
                const totalWork = job.jobType.operations.reduce((sum, o) => {
                    const mIds = Object.keys(o.feasibleMachines);
                    let ap = 0; mIds.forEach(mId => { ap += o.feasibleMachines[mId].processTime; });
                    return sum + (ap / mIds.length);
                }, 0) * job.actualBatchSize / this.workerProductivity;
                return { idx, score: 7 * totalWork + 11 * pt + 12 * (remainingOps + this.currentTime) };
            }
            if (this.priorityRule === 'C6') {
                const totalWork = job.jobType.operations.reduce((sum, o) => {
                    const mIds = Object.keys(o.feasibleMachines);
                    let ap = 0; mIds.forEach(mId => { ap += o.feasibleMachines[mId].processTime; });
                    return sum + (ap / mIds.length);
                }, 0) * job.actualBatchSize / this.workerProductivity;
                return { idx, score: -(totalWork / (3 + job.jobType.operations.length - remainingOps)) };
            }

            // Custom CDR formula eval
            if (this.priorityRule === 'CUSTOM') {
                try {
                    // Safe evaluation
                    const context = { PT: pt, ST: st, DD: dd, RO: remainingOps, SL: slack, CR: cr, RW: remainingWork };
                    let formula = this.customCDR;
                    Object.keys(context).forEach(key => {
                        formula = formula.replace(new RegExp(key, 'g'), context[key]);
                    });
                    const res = Function(`"use strict"; return (${formula})`)();
                    return { idx, score: res };
                } catch (e) {
                    return { idx, score: pt }; // fallback to SPT
                }
            }

            // Return params object for dynamic MCDM calculation
            return {
                idx,
                params: {
                    PT: pt,
                    ST: st,
                    DD: dd,
                    RO: remainingOps,
                    SL: slack,
                    RW: remainingWork
                }
            };
        });

        // If MCDM prioritisation is selected
        if (['SAW', 'TOPSIS', 'COPRAS', 'MCDM'].includes(this.priorityRule)) {
            // Get active criteria and weights from user configuration
            const activeCriteria = Object.keys(this.mcdmCriteria).filter(k => this.mcdmCriteria[k].enabled);
            
            // If no criteria selected, default to PT
            const finalCriteria = activeCriteria.length > 0 ? activeCriteria : ['PT'];
            
            const rawWeights = finalCriteria.map(k => this.mcdmCriteria[k]?.weight || 1.0);
            const sumWeights = rawWeights.reduce((a, b) => a + b, 0) || 1.0;
            const normalizedWeights = rawWeights.map(w => w / sumWeights); // Auto normalize weights!
            
            const criteriaTypes = finalCriteria.map(k => this.mcdmCriteria[k]?.type || 'cost');

            const attrMatrix = scores.map(s => finalCriteria.map(k => s.params[k]));
            
            let mcdmScores = [];
            const method = this.priorityRule === 'MCDM' ? this.mcdmMethod : this.priorityRule;
            
            if (method === 'TOPSIS') {
                mcdmScores = solveTOPSIS(attrMatrix, normalizedWeights, criteriaTypes, 'vector');
            } else if (method === 'COPRAS') {
                mcdmScores = solveCOPRAS(attrMatrix, normalizedWeights, criteriaTypes);
            } else if (method === 'SAW') {
                mcdmScores = solveSAW(attrMatrix, normalizedWeights, criteriaTypes);
            }

            // For TOPSIS, COPRAS, SAW, higher score represents the best job to select
            let bestIndex = 0;
            let maxScore = -Infinity;
            for (let i = 0; i < mcdmScores.length; i++) {
                if (mcdmScores[i] > maxScore) {
                    maxScore = mcdmScores[i];
                    bestIndex = i;
                }
            }
            return queue.indexOf(queue[bestIndex]);
        }

        // For standard rules (SPT, EDD etc., lower score is better)
        scores.sort((a, b) => a.score - b.score);
        return queue.indexOf(queue[scores[0].idx]);
    }

    handleEvent(event) {
        const state = this.machineStates[event.machineId];
        
        switch (event.type) {
            case 'SETUP_END':
                this.startProcessingJob(event.machineId, event.job, event.processDuration);
                break;
                
            case 'PROCESS_END':
                state.status = 'idle';
                state.lastJobType = event.job.jobType.id;
                state.currentJob = null;
                
                // Progress job to next operation
                event.job.currentOpIndex++;
                this.routeJobToNextMachine(event.job);
                
                // Check if a maintenance is pending
                if (state.maintenanceDueQueue && state.maintenanceDueQueue.length > 0) {
                    const maintEvent = state.maintenanceDueQueue.shift();
                    state.status = 'maintenance';
                    state.freeAt = this.currentTime + maintEvent.duration;
                    state.totalMaintenanceTime += maintEvent.duration;

                    // Log maintenance
                    this.ganttLog.push({
                        resourceId: maintEvent.machineId,
                        jobId: 'Maintenance',
                        jobName: 'Maintenance',
                        batchId: '',
                        opName: 'Scheduled Maint',
                        start: this.currentTime,
                        end: state.freeAt,
                        type: 'maintenance'
                    });

                    this.addEvent({
                        time: state.freeAt,
                        type: 'MAINTENANCE_END',
                        machineId: maintEvent.machineId
                    });
                } else {
                    // Process next waiting job on this machine
                    this.processMachineQueue(event.machineId);
                }
                break;
                
            case 'MAINTENANCE_START':
                // Check if machine is busy. If busy, postpone maintenance until ongoing batch is finished.
                if (state.status === 'busy' || state.status === 'setup') {
                    if (!state.maintenanceDueQueue) {
                        state.maintenanceDueQueue = [];
                    }
                    state.maintenanceDueQueue.push(event);
                } else {
                    state.status = 'maintenance';
                    state.freeAt = this.currentTime + event.duration;
                    state.totalMaintenanceTime += event.duration;

                    // Log maintenance
                    this.ganttLog.push({
                        resourceId: event.machineId,
                        jobId: 'Maintenance',
                        jobName: 'Maintenance',
                        batchId: '',
                        opName: 'Scheduled Maint',
                        start: this.currentTime,
                        end: state.freeAt,
                        type: 'maintenance'
                    });

                    this.addEvent({
                        time: state.freeAt,
                        type: 'MAINTENANCE_END',
                        machineId: event.machineId
                    });
                }
                break;
                
            case 'MAINTENANCE_END':
                state.status = 'idle';
                this.processMachineQueue(event.machineId);
                break;
        }
    }

    calculateMetrics() {
        const completedJobs = [];
        let totalMakespan = 0;
        let totalFlowTime = 0;
        let totalTardiness = 0;
        let tardyJobsCount = 0;
        let valueAddTotal = 0;
        let nonValueAddTotal = 0;
        
        // Find makespan and job aggregations
        this.ganttLog.forEach(log => {
            if (log.end > totalMakespan) totalMakespan = log.end;
        });

        // Parse machines metrics
        const machineReport = {};
        Object.keys(this.machineStates).forEach(mId => {
            const ms = this.machineStates[mId];
            ms.totalIdleTime = Math.max(0, totalMakespan - ms.totalBusyTime - ms.totalSetupTime - ms.totalMaintenanceTime);
            
            machineReport[mId] = {
                id: mId,
                name: this.machines.find(m => m.id === mId).name,
                utilization: ((ms.totalBusyTime / (totalMakespan || 1)) * 100).toFixed(1),
                busy: ms.totalBusyTime.toFixed(1),
                setup: ms.totalSetupTime.toFixed(1),
                maintenance: ms.totalMaintenanceTime.toFixed(1),
                idle: ms.totalIdleTime.toFixed(1),
                queueTime: (ms.totalQueueTime || 0).toFixed(1),
                operationsProcessed: ms.operationsProcessed || 0
            };
            valueAddTotal += ms.totalBusyTime;
            nonValueAddTotal += ms.totalSetupTime + ms.totalMaintenanceTime;
        });

        // Parse Job Types detailed metrics
        const jobReport = {};
        this.jobTypes.forEach(jt => {
            jobReport[jt.id] = {
                id: jt.id,
                name: jt.name,
                demand: jt.demand,
                batchesProcessed: 0,
                totalValueAdd: 0,
                totalNonValueAdd: 0,
                totalQueueTime: 0,
                totalFlowTime: 0,
                totalTardiness: 0,
                tardyCount: 0
            };
        });

        this.simulatedJobInstances.forEach(job => {
            const jt = job.jobType;
            const rep = jobReport[jt.id];
            
            // Only aggregate completed job instances for flow times / tardiness / queue calculations
            if (job.endTime !== null) {
                rep.batchesProcessed++;
                rep.totalValueAdd += job.totalValueAdd || 0;
                rep.totalNonValueAdd += job.totalNonValueAdd || 0;
                rep.totalQueueTime += job.totalQueueTime || 0;
                
                const flow = job.endTime - job.arrivalTime;
                rep.totalFlowTime += flow;
                
                const dueDate = jt.dueDate || this.simDuration;
                const tardy = Math.max(0, job.endTime - dueDate);
                rep.totalTardiness += tardy;
                if (tardy > 0) rep.tardyCount++;
            }
        });

        const formattedJobMetrics = Object.values(jobReport).map(rep => {
            const count = rep.batchesProcessed || 1;
            return {
                id: rep.id,
                name: rep.name,
                demand: rep.demand,
                processed: rep.batchesProcessed,
                valueAdd: (rep.totalValueAdd / count).toFixed(1),
                nonValueAdd: (rep.totalNonValueAdd / count).toFixed(1),
                queueTime: (rep.totalQueueTime / count).toFixed(1),
                flowTime: (rep.totalFlowTime / count).toFixed(1),
                tardiness: (rep.totalTardiness / count).toFixed(1),
                tardyCount: rep.tardyCount,
                utilization: ((rep.totalValueAdd / (rep.totalFlowTime || 1)) * 100).toFixed(1)
            };
        });

        // Calculate flow times of completed jobs
        const jobLifeTimes = {};
        this.ganttLog.forEach(log => {
            if (log.type === 'process' || log.type === 'setup') {
                if (!jobLifeTimes[log.jobId]) {
                    jobLifeTimes[log.jobId] = {
                        id: log.jobId,
                        name: log.jobName,
                        batch: log.batchId,
                        start: log.start,
                        end: log.end
                    };
                } else {
                    if (log.start < jobLifeTimes[log.jobId].start) jobLifeTimes[log.jobId].start = log.start;
                    if (log.end > jobLifeTimes[log.jobId].end) jobLifeTimes[log.jobId].end = log.end;
                }
            }
        });

        const jobList = Object.values(jobLifeTimes);
        jobList.forEach(job => {
            const flow = job.end - job.start;
            totalFlowTime += flow;
            
            const jtName = job.name;
            const jt = this.jobTypes.find(j => j.name === jtName);
            const dueDate = jt ? jt.dueDate : this.simDuration;
            const tardy = Math.max(0, job.end - dueDate);
            totalTardiness += tardy;
            if (tardy > 0) tardyJobsCount++;
        });

        const meanFlowTime = jobList.length > 0 ? totalFlowTime / jobList.length : 0;
        const meanTardiness = jobList.length > 0 ? totalTardiness / jobList.length : 0;

        return {
            makespan: totalMakespan.toFixed(2),
            meanFlowTime: meanFlowTime.toFixed(2),
            meanTardiness: meanTardiness.toFixed(2),
            tardyJobs: tardyJobsCount,
            totalJobs: jobList.length,
            valueAddingTime: valueAddTotal.toFixed(2),
            nonValueAddingTime: nonValueAddTotal.toFixed(2),
            machineMetrics: Object.values(machineReport),
            jobMetrics: formattedJobMetrics,
            ganttLog: this.ganttLog
        };
    }
}
