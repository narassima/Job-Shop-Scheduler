import { JobShopSimulation } from './engine.js';

// Clean Single Widescreen Preset (Standard 3x3 Flexible Job Shop)
const DEFAULT_PRESET = {
    name: "Standard 3x3 Flexible Job Shop",
    simDuration: 5, // Days
    simDurationUnit: "days",
    timeUnit: "mins",
    hoursPerShift: 8,
    shiftsPerDay: 3,
    workerProductivity: 1.0,
    wastageRate: 0.0,
    priorityRule: "SPT",
    customCDR: "1.5 * PT - 0.5 * SL",
    machineAssignment: "LQL",
    mcdm: {
        criteria: {
            PT: { enabled: true, weight: 0.4, type: "cost" },
            ST: { enabled: false, weight: 0.1, type: "cost" },
            DD: { enabled: true, weight: 0.3, type: "cost" },
            RO: { enabled: false, weight: 0.1, type: "cost" },
            SL: { enabled: true, weight: 0.3, type: "benefit" },
            RW: { enabled: false, weight: 0.1, type: "cost" }
        }
    },
    machines: [
        { id: "M1", name: "Lathe", maintenance: [{ day: 1, shift: 1, hour: 0.5, duration: 30, durationUnit: 'mins' }] },
        { id: "M2", name: "Milling", maintenance: [] },
        { id: "M3", name: "Drilling", maintenance: [] }
    ],
    jobTypes: [
        {
            id: "J1",
            name: "Job Type 1",
            demand: 6,
            batchSize: 2,
            dueDate: 12,
            dueDateUnit: 'hours',
            priority: 2,
            operations: [
                {
                    name: "Turning",
                    feasibleMachines: {
                        M1: { processTime: 8, processTimeUnit: 'mins', setupTime: 2, setupTimeUnit: 'mins' },
                        M2: { processTime: 12, processTimeUnit: 'mins', setupTime: 3, setupTimeUnit: 'mins' }
                    }
                },
                {
                    name: "Drilling",
                    feasibleMachines: {
                        M3: { processTime: 5, processTimeUnit: 'mins', setupTime: 1, setupTimeUnit: 'mins' }
                    }
                }
            ]
        },
        {
            id: "J2",
            name: "Job Type 2",
            demand: 9,
            batchSize: 3,
            dueDate: 24,
            dueDateUnit: 'hours',
            priority: 1,
            operations: [
                {
                    name: "Milling",
                    feasibleMachines: {
                        M2: { processTime: 10, processTimeUnit: 'mins', setupTime: 4, setupTimeUnit: 'mins' },
                        M1: { processTime: 15, processTimeUnit: 'mins', setupTime: 3, setupTimeUnit: 'mins' }
                    }
                },
                {
                    name: "Boring",
                    feasibleMachines: {
                        M3: { processTime: 7, processTimeUnit: 'mins', setupTime: 2, setupTimeUnit: 'mins' }
                    }
                }
            ]
        },
        {
            id: "J3",
            name: "Job Type 3",
            demand: 4,
            batchSize: 2,
            dueDate: 18,
            dueDateUnit: 'hours',
            priority: 3,
            operations: [
                {
                    name: "Grinding",
                    feasibleMachines: {
                        M3: { processTime: 6, processTimeUnit: 'mins', setupTime: 2, setupTimeUnit: 'mins' },
                        M1: { processTime: 9, processTimeUnit: 'mins', setupTime: 3, setupTimeUnit: 'mins' }
                    }
                },
                {
                    name: "Polishing",
                    feasibleMachines: {
                        M2: { processTime: 8, processTimeUnit: 'mins', setupTime: 2, setupTimeUnit: 'mins' }
                    }
                }
            ]
        }
    ]
};

let currentConfig = JSON.parse(JSON.stringify(DEFAULT_PRESET));
let lastSimulationResults = null;

document.addEventListener('DOMContentLoaded', () => {
    initUI();
    loadConfigToForms();
    runSimulation();
});

function initUI() {
    // Stepper tabs navigation
    const navBtns = document.querySelectorAll('.nav-step-btn');
    navBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            navBtns.forEach(b => {
                b.classList.remove('active');
                b.style.background = 'none';
                b.style.color = 'var(--text-secondary)';
                b.style.border = 'none';
            });
            document.querySelectorAll('.section-view').forEach(c => c.style.display = 'none');
            
            btn.classList.add('active');
            btn.style.background = 'rgba(2, 132, 199, 0.1)';
            btn.style.color = 'var(--primary)';
            btn.style.border = '1px solid rgba(2, 132, 199, 0.25)';

            const sectionId = btn.getAttribute('data-section');
            document.getElementById(sectionId).style.display = 'block';
        });
    });

    // Next / Prev buttons within pages
    document.querySelectorAll('.btn-next-step, .btn-prev-step').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetSection = btn.getAttribute('data-target');
            const navBtn = document.querySelector(`.nav-step-btn[data-section="${targetSection}"]`);
            if (navBtn) {
                navBtn.click();
            }
        });
    });

    // Preset selector
    const presetSelect = document.getElementById('preset-select');
    if (presetSelect) {
        presetSelect.addEventListener('change', (e) => {
            currentConfig = JSON.parse(JSON.stringify(DEFAULT_PRESET));
            loadConfigToForms();
            runSimulation();
            
            // Navigate directly to outputs when preset changes
            document.getElementById('nav-btn-outputs').click();
        });
    }

    // Reset button loads Standard 3x3 small preset and immediately shows inputs and outputs
    document.getElementById('reset-btn').addEventListener('click', () => {
        currentConfig = JSON.parse(JSON.stringify(DEFAULT_PRESET));
        const presetSel = document.getElementById('preset-select');
        if (presetSel) {
            presetSel.value = 'simple';
        }
        loadConfigToForms();
        runSimulation();
        
        // Show Outputs tab immediately
        document.getElementById('nav-btn-outputs').click();
    });

    // Erase All button clears everything and goes to Step 1
    document.getElementById('erase-btn').addEventListener('click', () => {
        currentConfig = {
            name: "Empty Shop",
            simDuration: 1,
            simDurationUnit: "days",
            timeUnit: "mins",
            hoursPerShift: 8,
            shiftsPerDay: 3,
            workerProductivity: 1.0,
            wastageRate: 0.0,
            machines: [],
            jobTypes: []
        };
        loadConfigToForms();
        runSimulation();
        document.querySelector('.nav-step-btn[data-section="section-setup"]').click();
    });

    // Add Machine Button
    document.getElementById('add-machine-btn').addEventListener('click', () => {
        const id = 'M' + (currentConfig.machines.length + 1);
        currentConfig.machines.push({
            id: id,
            name: `Machine ${id.substring(1)}`,
            maintenance: []
        });
        renderMachinesForm();
    });

    // Add Job Button
    document.getElementById('add-job-btn').addEventListener('click', () => {
        const id = 'J' + (currentConfig.jobTypes.length + 1);
        currentConfig.jobTypes.push({
            id: id,
            name: `Job Type ${id.substring(1)}`,
            demand: 5,
            batchSize: 1,
            dueDate: 12,
            dueDateUnit: 'hours',
            priority: 1,
            operations: []
        });
        renderJobsForm();
    });

    // Priority Rule change listener
    const priorityRuleSelect = document.getElementById('priorityRule');
    const customCDRGroup = document.getElementById('custom-cdr-group');
    const customCDRInput = document.getElementById('customCDR');

    priorityRuleSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        customCDRGroup.style.display = (val === 'CUSTOM') ? 'block' : 'none';
        
        const mcdmBuilderGroup = document.getElementById('mcdm-builder-group');
        if (mcdmBuilderGroup) {
            mcdmBuilderGroup.style.display = ['SAW', 'TOPSIS', 'COPRAS'].includes(val) ? 'block' : 'none';
        }
        
        currentConfig.priorityRule = val;
        updateMCDMBuilderUI();
    });

    // Real-time synchronization of the custom expression
    if (customCDRInput) {
        customCDRInput.addEventListener('input', (e) => {
            currentConfig.customCDR = e.target.value;
        });
    }

    // Token inserts for Formula Builder (only for .token elements that are NOT MCDM parameter tokens)
    document.querySelectorAll('.token:not(.mcdm-param-token)').forEach(token => {
        token.addEventListener('click', () => {
            const input = document.getElementById('customCDR');
            if (input) {
                input.value += token.getAttribute('data-token');
                currentConfig.customCDR = input.value;
                input.focus();
            }
        });
    });

    // MCDM Token clicks
    document.querySelectorAll('.mcdm-param-token').forEach(token => {
        token.addEventListener('click', () => {
            const param = token.getAttribute('data-param');
            if (!currentConfig.mcdm) {
                currentConfig.mcdm = {
                    criteria: {
                        PT: { enabled: true, weight: 0.4, type: "cost" },
                        ST: { enabled: false, weight: 0.1, type: "cost" },
                        DD: { enabled: true, weight: 0.3, type: "cost" },
                        RO: { enabled: false, weight: 0.1, type: "cost" },
                        SL: { enabled: true, weight: 0.3, type: "benefit" },
                        RW: { enabled: false, weight: 0.1, type: "cost" }
                    }
                };
            }
            if (currentConfig.mcdm.criteria[param]) {
                currentConfig.mcdm.criteria[param].enabled = !currentConfig.mcdm.criteria[param].enabled;
                updateMCDMBuilderUI();
            }
        });
    });

    // Form submission
    const runBtn = document.getElementById('run-sim-btn');
    runBtn.addEventListener('click', () => {
        if (!validateShifts()) return;
        saveFormsToConfig();
        runSimulation();
        document.getElementById('nav-btn-outputs').click();
    });

    // Excel/CSV download click event
    document.getElementById('download-report-btn').addEventListener('click', () => {
        downloadExcelCSVReport();
    });

    // Shift validation keyup/input listeners
    const hoursIn = document.getElementById('hoursPerShift');
    const shiftsIn = document.getElementById('shiftsPerDay');
    if (hoursIn) hoursIn.addEventListener('input', validateShifts);
    if (shiftsIn) shiftsIn.addEventListener('input', validateShifts);

    // Guide PDF download click event
    const downloadGuideBtn = document.getElementById('download-guide-pdf-btn');
    if (downloadGuideBtn) {
        downloadGuideBtn.addEventListener('click', () => {
            downloadGuidePDF();
        });
    }
}

function validateShifts() {
    const hoursInput = document.getElementById('hoursPerShift');
    const shiftsInput = document.getElementById('shiftsPerDay');
    if (!hoursInput || !shiftsInput) return true;

    const hours = parseFloat(hoursInput.value) || 8;
    const shifts = parseFloat(shiftsInput.value) || 3;
    const product = hours * shifts;

    const errorDiv = document.getElementById('shift-validation-error');
    const nextBtns = document.querySelectorAll('.btn-next-step');
    const runBtn = document.getElementById('run-sim-btn');

    if (product > 24) {
        if (errorDiv) errorDiv.style.display = 'block';
        nextBtns.forEach(btn => btn.setAttribute('disabled', 'true'));
        if (runBtn) runBtn.setAttribute('disabled', 'true');
        return false;
    } else {
        if (errorDiv) errorDiv.style.display = 'none';
        nextBtns.forEach(btn => btn.removeAttribute('disabled'));
        if (runBtn) runBtn.removeAttribute('disabled');
        return true;
    }
}

function loadConfigToForms() {
    // Validate shifts on load
    validateShifts();
    // Basic Details
    document.getElementById('simDuration').value = currentConfig.simDuration;
    const durUnit = document.getElementById('simDurationUnit');
    if (durUnit) {
        durUnit.value = currentConfig.simDurationUnit || 'days';
    }
    document.getElementById('timeUnit').value = currentConfig.timeUnit;
    document.getElementById('hoursPerShift').value = currentConfig.hoursPerShift || 8;
    document.getElementById('shiftsPerDay').value = currentConfig.shiftsPerDay || 3;
    document.getElementById('workerProductivity').value = currentConfig.workerProductivity;
    document.getElementById('wastageRate').value = currentConfig.wastageRate;
    
    // Scheduling Rules Details
    document.getElementById('priorityRule').value = currentConfig.priorityRule || 'SPT';
    document.getElementById('customCDR').value = currentConfig.customCDR || '1.5 * PT - 0.5 * SL';
    document.getElementById('machineAssignment').value = currentConfig.machineAssignment || 'LQL';
    
    // Toggle formula editor view on load if default rule is custom
    const priorityRule = document.getElementById('priorityRule').value;
    document.getElementById('custom-cdr-group').style.display = (priorityRule === 'CUSTOM') ? 'block' : 'none';
    
    const mcdmBuilderGroup = document.getElementById('mcdm-builder-group');
    if (mcdmBuilderGroup) {
        mcdmBuilderGroup.style.display = ['SAW', 'TOPSIS', 'COPRAS'].includes(priorityRule) ? 'block' : 'none';
    }
    updateMCDMBuilderUI();

    renderMachinesForm();
    renderJobsForm();
}

function saveFormsToConfig() {
    currentConfig.simDuration = parseFloat(document.getElementById('simDuration').value) || 5;
    const durUnit = document.getElementById('simDurationUnit');
    currentConfig.simDurationUnit = durUnit ? durUnit.value : 'days';
    currentConfig.timeUnit = document.getElementById('timeUnit').value;
    currentConfig.hoursPerShift = parseFloat(document.getElementById('hoursPerShift').value) || 8;
    currentConfig.shiftsPerDay = parseFloat(document.getElementById('shiftsPerDay').value) || 3;
    currentConfig.workerProductivity = parseFloat(document.getElementById('workerProductivity').value) || 1.0;
    currentConfig.wastageRate = parseFloat(document.getElementById('wastageRate').value) || 0.0;
    
    // Save scheduling rules
    currentConfig.priorityRule = document.getElementById('priorityRule').value;
    currentConfig.customCDR = document.getElementById('customCDR').value;
    currentConfig.machineAssignment = document.getElementById('machineAssignment').value;
}

function toMins(val, unit) {
    return unit === 'hours' ? val * 60 : val;
}

function renderMachinesForm() {
    const container = document.getElementById('machines-form-container');
    container.innerHTML = '';

    if (currentConfig.machines.length === 0) {
        container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); font-size: 0.9rem; padding: 40px 0;">No machines added yet. Click 'Add Machine' to customize your resources.</div>`;
        return;
    }

    currentConfig.machines.forEach((mach, mIdx) => {
        const card = document.createElement('div');
        card.className = 'form-item-card';
        card.innerHTML = `
            <div class="form-item-header">
                <span class="form-item-title">🖥️ ${mach.id}</span>
                <button class="btn-delete" data-type="machine" data-idx="${mIdx}">❌ Delete Machine</button>
            </div>
            <div class="form-group">
                <label>
                    Machine Name 
                    <span class="info-icon" title="Identifies the machine resource on Gantt and allocation tables.">i</span>
                </label>
                <input type="text" value="${mach.name}" data-prop="name" data-idx="${mIdx}">
                <span class="info-help-text">Name / description of the production work center.</span>
            </div>
            
            <div style="margin-top: 14px; border-top: 1px solid var(--border-color); padding-top: 10px;">
                <label style="font-size: 0.8rem; color: var(--primary); font-weight: 700;">🔧 Scheduled Machine Maintenance</label>
                <div style="font-size: 0.78rem; background: #e0f2fe; color: #0369a1; padding: 10px; border-radius: var(--radius-sm); margin-bottom: 10px; border: 1px solid rgba(2, 132, 199, 0.25); line-height: 1.4;">
                    <strong>🕒 How Downtime is Scheduled (Simple Guide):</strong>
                    <br>Downtime starts at Day <strong>D</strong>, Shift <strong>S</strong>, Hour <strong>H</strong>:
                    <br>• Hours from previous days: <code>(D - 1) × Hours in a Day</code>
                    <br>• Hours from previous shifts today: <code>(S - 1) × Hours in a Shift</code>
                    <br>• Hour inside this shift: <code>H</code>
                    <br><strong>Simple Total Start Hour:</strong> Sum of the three steps above.
                </div>
                
                <div id="maint-list-${mIdx}" style="display: flex; flex-direction: column; gap: 8px; margin-top: 4px;">
                    ${mach.maintenance.length > 0 ? `
                        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr 1.2fr auto; gap: 6px; font-size: 0.75rem; font-weight: bold; color: var(--text-secondary); margin-bottom: 2px; text-align: center;">
                            <div>Day Index</div>
                            <div>Shift #</div>
                            <div>Hour of Shift</div>
                            <div>Downtime Duration</div>
                            <div></div>
                        </div>
                    ` : ''}
                    ${mach.maintenance.map((maint, maintIdx) => `
                        <div class="feasible-mach-row" style="grid-template-columns: 1fr 1fr 1fr 1.2fr auto; gap: 6px; margin: 0; padding: 0; border: none;">
                            <input type="number" placeholder="Day #" value="${maint.day || 1}" min="1" class="maint-day-input" data-m-idx="${mIdx}" data-idx="${maintIdx}" style="text-align: center;" title="Calendar day index (e.g., 1 for Day 1, 2 for Day 2).">
                            <input type="number" placeholder="Shift" value="${maint.shift || 1}" min="1" max="${currentConfig.shiftsPerDay || 3}" class="maint-shift-input" data-m-idx="${mIdx}" data-idx="${maintIdx}" style="text-align: center;" title="Active work shift (Shift 1 to Shift ${currentConfig.shiftsPerDay || 3}).">
                            <input type="number" placeholder="Hour" value="${maint.hour || 0}" min="0" max="${(currentConfig.hoursPerShift || 8) - 1}" class="maint-hour-input" data-m-idx="${mIdx}" data-idx="${maintIdx}" style="text-align: center;" title="Hour inside the selected shift (Hour 0 to Hour ${(currentConfig.hoursPerShift || 8) - 1}).">
                            <div class="input-with-unit">
                                <input type="number" placeholder="Duration" value="${maint.duration}" class="maint-dur-input" data-m-idx="${mIdx}" data-idx="${maintIdx}" title="Maintenance duration.">
                                <select class="maint-dur-unit" data-m-idx="${mIdx}" data-idx="${maintIdx}" title="Duration time unit.">
                                    <option value="mins" ${maint.durationUnit === 'mins' ? 'selected' : ''}>Mins</option>
                                    <option value="hours" ${maint.durationUnit === 'hours' ? 'selected' : ''}>Hours</option>
                                </select>
                            </div>
                            <button class="btn-delete maint-delete-btn" data-m-idx="${mIdx}" data-idx="${maintIdx}">❌</button>
                        </div>
                        <div style="font-size: 0.72rem; color: #475569; margin-top: -2px; margin-bottom: 12px; padding: 4px 8px; background: #f8fafc; border-left: 2px solid #3b82f6; border-radius: 0 4px 4px 0;">
                            💡 <strong>Operator View:</strong> Machine goes offline on <strong>Day ${maint.day || 1}</strong> during <strong>Shift ${maint.shift || 1}</strong> (at Hour ${maint.hour || 0} of that shift) for a total of <strong>${maint.duration || 0} ${maint.durationUnit || 'mins'}</strong>.
                        </div>
                    `).join('')}
                </div>
                <button class="btn-add-sub add-maint-btn" data-idx="${mIdx}">➕ Add Maintenance Slot</button>
            </div>
        `;

        card.querySelector('input[data-prop="name"]').addEventListener('input', (e) => { mach.name = e.target.value; });

        card.querySelector('.add-maint-btn').addEventListener('click', () => {
            mach.maintenance.push({ day: 1, shift: 1, hour: 0, duration: 30, durationUnit: 'mins' });
            renderMachinesForm();
        });

        card.querySelectorAll('.maint-delete-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.getAttribute('data-idx'));
                mach.maintenance.splice(idx, 1);
                renderMachinesForm();
            });
        });

        card.querySelectorAll('.maint-day-input').forEach(input => {
            input.addEventListener('input', (e) => {
                const idx = parseInt(input.getAttribute('data-idx'));
                mach.maintenance[idx].day = parseInt(e.target.value) || 1;
            });
        });
        
        card.querySelectorAll('.maint-shift-input').forEach(input => {
            input.addEventListener('input', (e) => {
                const idx = parseInt(input.getAttribute('data-idx'));
                mach.maintenance[idx].shift = parseInt(e.target.value) || 1;
            });
        });

        card.querySelectorAll('.maint-hour-input').forEach(input => {
            input.addEventListener('input', (e) => {
                const idx = parseInt(input.getAttribute('data-idx'));
                mach.maintenance[idx].hour = parseFloat(e.target.value) || 0;
            });
        });

        card.querySelectorAll('.maint-dur-input').forEach(input => {
            input.addEventListener('input', (e) => {
                const idx = parseInt(input.getAttribute('data-idx'));
                mach.maintenance[idx].duration = parseFloat(e.target.value) || 0;
            });
        });
        card.querySelectorAll('.maint-dur-unit').forEach(sel => {
            sel.addEventListener('change', (e) => {
                const idx = parseInt(sel.getAttribute('data-idx'));
                mach.maintenance[idx].durationUnit = e.target.value;
            });
        });

        card.querySelector('.btn-delete').addEventListener('click', () => {
            currentConfig.machines.splice(mIdx, 1);
            renderMachinesForm();
        });

        container.appendChild(card);
    });
}

function renderJobsForm() {
    const container = document.getElementById('jobs-form-container');
    container.innerHTML = '';

    if (currentConfig.jobTypes.length === 0) {
        container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); font-size: 0.9rem; padding: 40px 0;">No jobs added yet. Click 'Add Job Type' to customize your products.</div>`;
        return;
    }

    currentConfig.jobTypes.forEach((job, jIdx) => {
        const card = document.createElement('div');
        card.className = 'form-item-card';
        card.innerHTML = `
            <div class="form-item-header">
                <span class="form-item-title">📦 ${job.id}</span>
                <button class="btn-delete" data-type="job" data-idx="${jIdx}">❌ Delete Job</button>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>
                        Job Name
                        <span class="info-icon" title="Unique product title identifier.">i</span>
                    </label>
                    <input type="text" value="${job.name}" data-prop="name" data-idx="${jIdx}">
                    <span class="info-help-text">Description of the component variant.</span>
                </div>
                <div class="form-group">
                    <label>
                        Demand Volume
                        <span class="info-icon" title="Quantity required for this cycle.">i</span>
                    </label>
                    <input type="number" value="${job.demand}" data-prop="demand" data-idx="${jIdx}">
                    <span class="info-help-text">Total pieces targeted.</span>
                </div>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>
                        Batch Size
                        <span class="info-icon" title="Number of units processed as a single block.">i</span>
                    </label>
                    <input type="number" value="${job.batchSize || 1}" data-prop="batchSize" data-idx="${jIdx}">
                    <span class="info-help-text">Lot block size coefficient.</span>
                </div>
                <div class="form-group">
                    <label>
                        Delivery Due Date
                        <span class="info-icon" title="Completion deadline before tardiness triggers.">i</span>
                    </label>
                    <div class="input-with-unit">
                        <input type="number" value="${job.dueDate}" data-prop="dueDate" data-idx="${jIdx}">
                        <select class="due-date-unit-select" data-idx="${jIdx}">
                            <option value="mins" ${job.dueDateUnit === 'mins' ? 'selected' : ''}>Mins</option>
                            <option value="hours" ${job.dueDateUnit === 'hours' ? 'selected' : ''}>Hours</option>
                        </select>
                    </div>
                    <span class="info-help-text">Lateness threshold marker.</span>
                </div>
            </div>

            <!-- Operations Section -->
            <div style="margin-top: 14px; border-top: 1px solid var(--border-color); padding-top: 10px;">
                <label style="font-size: 0.82rem; color: var(--primary); font-weight: 700;">🔄 Process sequence:</label>
                <span class="info-help-text" style="margin-bottom: 8px;">Process times and setup times are <strong>PER SINGLE UNIT</strong>. Total batch times are automatically calculated.</span>
                
                <div id="ops-list-${jIdx}" style="display: flex; flex-direction: column; gap: 10px; margin-top: 6px;">
                    ${job.operations.map((op, opIdx) => {
                        const feasibleKeys = Object.keys(op.feasibleMachines);
                        return `
                            <div class="op-form-card">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                    <strong style="font-size: 0.8rem; color: var(--text-secondary);">Process ${opIdx + 1}:</strong>
                                    <button class="btn-delete op-delete-btn" data-j-idx="${jIdx}" data-op-idx="${opIdx}">Delete Step</button>
                                </div>
                                <div class="form-group" style="margin-bottom: 8px;">
                                    <input type="text" placeholder="Process Step Name" value="${op.name}" class="op-name-input" data-j-idx="${jIdx}" data-op-idx="${opIdx}">
                                </div>

                                <div style="margin-top: 6px;">
                                    <label style="font-size: 0.72rem; font-weight: bold; color: var(--text-muted); display: block; margin-bottom: 4px;">Feasible Machine Setup & Processing (Per Unit):</label>
                                    
                                    <div style="display: grid; grid-template-columns: 1fr 1fr 1fr auto; gap: 8px; font-size: 0.7rem; font-weight: bold; color: var(--text-muted); padding-bottom: 2px;">
                                        <div>Capable Machine</div>
                                        <div>Process Time (Per Unit)</div>
                                        <div>Setup Time (Per Unit)</div>
                                        <div></div>
                                    </div>
                                    
                                    <div id="mach-routing-${jIdx}-${opIdx}" style="display: flex; flex-direction: column; gap: 4px;">
                                        ${feasibleKeys.map((mId, fIdx) => {
                                            const fMach = op.feasibleMachines[mId];
                                            return `
                                                <div class="feasible-mach-row">
                                                    <select class="f-mach-select" data-j-idx="${jIdx}" data-op-idx="${opIdx}" data-f-idx="${fIdx}">
                                                        ${currentConfig.machines.map(m => `<option value="${m.id}" ${m.id === mId ? 'selected' : ''}>${m.name}</option>`).join('')}
                                                    </select>
                                                    <div class="input-with-unit">
                                                        <input type="number" placeholder="Process (Per Unit)" value="${fMach.processTime}" class="f-pt-input" data-j-idx="${jIdx}" data-op-idx="${opIdx}" data-m-id="${mId}">
                                                        <select class="f-pt-unit" data-j-idx="${jIdx}" data-op-idx="${opIdx}" data-m-id="${mId}">
                                                            <option value="mins" ${fMach.processTimeUnit === 'mins' ? 'selected' : ''}>Mins</option>
                                                            <option value="hours" ${fMach.processTimeUnit === 'hours' ? 'selected' : ''}>Hours</option>
                                                        </select>
                                                    </div>
                                                    <div class="input-with-unit">
                                                        <input type="number" placeholder="Setup (Per Unit)" value="${fMach.setupTime || 0}" class="f-st-input" data-j-idx="${jIdx}" data-op-idx="${opIdx}" data-m-id="${mId}">
                                                        <select class="f-st-unit" data-j-idx="${jIdx}" data-op-idx="${opIdx}" data-m-id="${mId}">
                                                            <option value="mins" ${fMach.setupTimeUnit === 'mins' ? 'selected' : ''}>Mins</option>
                                                            <option value="hours" ${fMach.setupTimeUnit === 'hours' ? 'selected' : ''}>Hours</option>
                                                        </select>
                                                    </div>
                                                    <button class="btn-delete f-delete-btn" data-j-idx="${jIdx}" data-op-idx="${opIdx}" data-m-id="${mId}">❌</button>
                                                </div>
                                            `;
                                        }).join('')}
                                    </div>
                                    <button class="btn-add-sub add-feasible-mach-btn" data-j-idx="${jIdx}" data-op-idx="${opIdx}">➕ Add Feasible Resource Route</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
                <button class="btn-add-sub add-op-btn" data-idx="${jIdx}">➕ Add Process Step</button>
            </div>
        `;

        card.querySelector('input[data-prop="name"]').addEventListener('input', (e) => { job.name = e.target.value; });
        card.querySelector('input[data-prop="demand"]').addEventListener('input', (e) => { job.demand = parseInt(e.target.value) || 0; });
        card.querySelector('input[data-prop="batchSize"]').addEventListener('input', (e) => { job.batchSize = parseInt(e.target.value) || 1; });
        card.querySelector('input[data-prop="dueDate"]').addEventListener('input', (e) => { job.dueDate = parseFloat(e.target.value) || 120; });
        card.querySelector('.due-date-unit-select').addEventListener('change', (e) => { job.dueDateUnit = e.target.value; });

        card.querySelector('.add-op-btn').addEventListener('click', () => {
            job.operations.push({
                name: "New Operation",
                feasibleMachines: {}
            });
            if (currentConfig.machines.length > 0) {
                const firstMachineId = currentConfig.machines[0].id;
                job.operations[job.operations.length - 1].feasibleMachines[firstMachineId] = { 
                    processTime: 10, processTimeUnit: 'mins', setupTime: 2, setupTimeUnit: 'mins' 
                };
            }
            renderJobsForm();
        });

        card.querySelector('.btn-delete').addEventListener('click', () => {
            currentConfig.jobTypes.splice(jIdx, 1);
            renderJobsForm();
        });

        card.querySelectorAll('.op-delete-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const opIdx = parseInt(btn.getAttribute('data-op-idx'));
                job.operations.splice(opIdx, 1);
                renderJobsForm();
            });
        });

        card.querySelectorAll('.op-name-input').forEach(input => {
            input.addEventListener('input', (e) => {
                const opIdx = parseInt(input.getAttribute('data-op-idx'));
                job.operations[opIdx].name = e.target.value;
            });
        });

        card.querySelectorAll('.add-feasible-mach-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const opIdx = parseInt(btn.getAttribute('data-op-idx'));
                const assigned = Object.keys(job.operations[opIdx].feasibleMachines);
                const unassigned = currentConfig.machines.find(m => !assigned.includes(m.id));
                const targetMachId = unassigned ? unassigned.id : (currentConfig.machines[0] ? currentConfig.machines[0].id : null);
                
                if (targetMachId) {
                    job.operations[opIdx].feasibleMachines[targetMachId] = { 
                        processTime: 10, processTimeUnit: 'mins', setupTime: 2, setupTimeUnit: 'mins' 
                    };
                    renderJobsForm();
                } else {
                    alert("Please add more machines first before assigning feasibility.");
                }
            });
        });

        card.querySelectorAll('.f-delete-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const opIdx = parseInt(btn.getAttribute('data-op-idx'));
                const mId = btn.getAttribute('data-m-id');
                delete job.operations[opIdx].feasibleMachines[mId];
                renderJobsForm();
            });
        });

        card.querySelectorAll('.f-mach-select').forEach(sel => {
            sel.addEventListener('change', (e) => {
                const opIdx = parseInt(sel.getAttribute('data-op-idx'));
                const oldMId = sel.getAttribute('data-m-id') || Object.keys(job.operations[opIdx].feasibleMachines)[parseInt(sel.getAttribute('data-f-idx'))];
                const newMId = e.target.value;

                if (oldMId !== newMId) {
                    const savedData = job.operations[opIdx].feasibleMachines[oldMId] || { 
                        processTime: 10, processTimeUnit: 'mins', setupTime: 2, setupTimeUnit: 'mins' 
                    };
                    delete job.operations[opIdx].feasibleMachines[oldMId];
                    job.operations[opIdx].feasibleMachines[newMId] = savedData;
                    renderJobsForm();
                }
            });
        });

        card.querySelectorAll('.f-pt-input').forEach(input => {
            input.addEventListener('input', (e) => {
                const opIdx = parseInt(input.getAttribute('data-op-idx'));
                const mId = input.getAttribute('data-m-id');
                if (job.operations[opIdx].feasibleMachines[mId]) {
                    job.operations[opIdx].feasibleMachines[mId].processTime = parseFloat(e.target.value) || 0;
                }
            });
        });
        card.querySelectorAll('.f-pt-unit').forEach(sel => {
            sel.addEventListener('change', (e) => {
                const opIdx = parseInt(sel.getAttribute('data-op-idx'));
                const mId = sel.getAttribute('data-m-id');
                if (job.operations[opIdx].feasibleMachines[mId]) {
                    job.operations[opIdx].feasibleMachines[mId].processTimeUnit = e.target.value;
                }
            });
        });

        card.querySelectorAll('.f-st-input').forEach(input => {
            input.addEventListener('input', (e) => {
                const opIdx = parseInt(input.getAttribute('data-op-idx'));
                const mId = input.getAttribute('data-m-id');
                if (job.operations[opIdx].feasibleMachines[mId]) {
                    job.operations[opIdx].feasibleMachines[mId].setupTime = parseFloat(e.target.value) || 0;
                }
            });
        });
        card.querySelectorAll('.f-st-unit').forEach(sel => {
            sel.addEventListener('change', (e) => {
                const opIdx = parseInt(sel.getAttribute('data-op-idx'));
                const mId = sel.getAttribute('data-m-id');
                if (job.operations[opIdx].feasibleMachines[mId]) {
                    job.operations[opIdx].feasibleMachines[mId].setupTimeUnit = e.target.value;
                }
            });
        });

        container.appendChild(card);
    });
}

function runSimulation() {
    saveFormsToConfig();

    const priorityRule = document.getElementById('priorityRule').value;
    const customCDR = document.getElementById('customCDR').value;
    const machineAssignmentRule = document.getElementById('machineAssignment').value;

    // Safeguard for empty configs
    if (currentConfig.machines.length === 0 || currentConfig.jobTypes.length === 0) {
        document.getElementById('makespan-val').innerText = `0.00 mins`;
        document.getElementById('flow-time-val').innerText = `0.00 mins`;
        document.getElementById('tardiness-val').innerText = `0.00 mins`;
        document.getElementById('tardy-jobs-val').innerText = `0 / 0`;
        document.getElementById('va-val').innerText = `0.0 mins`;
        document.getElementById('nva-val').innerText = `0.0 mins`;
        document.getElementById('resource-util-list').innerHTML = `<div style="text-align: center; color: var(--text-muted); font-size: 0.85rem;">No utilization metrics to show. Add resources and run.</div>`;
        document.getElementById('machines-tbody').innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">Please add machines and jobs to run simulation.</td></tr>`;
        document.getElementById('gantt-chart-svg-container').innerHTML = `<div style="text-align: center; color: var(--text-muted); font-size: 0.9rem; padding: 40px 0;">No active schedule. Please configure your shop in the builder views.</div>`;
        
        const shopTb = document.getElementById('input-shop-tbody');
        const machTb = document.getElementById('input-machines-tbody');
        const jobsTb = document.getElementById('input-jobs-tbody');
        if (shopTb) shopTb.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">Please configure parameters.</td></tr>`;
        if (machTb) machTb.innerHTML = `<tr><td colspan="3" style="text-align: center; color: var(--text-muted);">Please configure resources.</td></tr>`;
        if (jobsTb) jobsTb.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">Please configure job matrices.</td></tr>`;
        return;
    }

    const hoursPerShift = currentConfig.hoursPerShift || 8;
    const shiftsPerDay = currentConfig.shiftsPerDay || 3;
    const hoursPerDay = hoursPerShift * shiftsPerDay;
    
    // Total duration in base minutes = days * hoursPerDay * 60
    const baseSimDuration = currentConfig.simDuration * hoursPerDay * 60;

    const convertedMachines = currentConfig.machines.map(m => {
        return {
            id: m.id,
            name: m.name,
            maintenance: m.maintenance.map(maint => {
                const absoluteHoursStart = ((maint.day || 1) - 1) * hoursPerDay + ((maint.shift || 1) - 1) * hoursPerShift + (maint.hour || 0);
                const absoluteMinsStart = absoluteHoursStart * 60;
                const absoluteDuration = toMins(maint.duration, maint.durationUnit || 'mins');
                return {
                    start: absoluteMinsStart,
                    duration: absoluteDuration
                };
            })
        };
    });

    const convertedJobTypes = currentConfig.jobTypes.map(job => {
        return {
            id: job.id,
            name: job.name,
            demand: job.demand,
            batchSize: job.batchSize || 1,
            dueDate: toMins(job.dueDate, job.dueDateUnit || 'mins'),
            priority: job.priority,
            operations: job.operations.map(op => {
                const convertedFeasible = {};
                Object.keys(op.feasibleMachines).forEach(mId => {
                    const f = op.feasibleMachines[mId];
                    convertedFeasible[mId] = {
                        processTime: toMins(f.processTime, f.processTimeUnit || 'mins'),
                        setupTime: toMins(f.setupTime || 0, f.setupTimeUnit || 'mins')
                    };
                });
                return {
                    name: op.name,
                    feasibleMachines: convertedFeasible
                };
            })
        };
    });

    const sim = new JobShopSimulation({
        machines: convertedMachines,
        jobTypes: convertedJobTypes,
        simDuration: baseSimDuration,
        timeUnit: currentConfig.timeUnit,
        workerProductivity: currentConfig.workerProductivity,
        wastageRate: currentConfig.wastageRate,
        priorityRule,
        customCDR,
        machineAssignmentRule,
        mcdmCriteria: currentConfig.mcdm ? currentConfig.mcdm.criteria : null
    });

    const results = sim.run();
    lastSimulationResults = results;

    renderDashboard(results);
    renderGanttChart(results.ganttLog, results.makespan);
    renderMachinesTable(results.machineMetrics);
    renderJobsPerformanceTable(results.jobMetrics);
    renderInputConfigurationOverview();
}

function renderInputConfigurationOverview() {
    // 1. Shop Parameters Table
    const shopTbody = document.getElementById('input-shop-tbody');
    if (shopTbody) {
        let ruleDisplay = `<span class="badge badge-primary">${currentConfig.priorityRule}</span>`;
        if (currentConfig.priorityRule === 'CUSTOM') {
            ruleDisplay += ` (<code>${currentConfig.customCDR}</code>)`;
        } else if (['SAW', 'TOPSIS', 'COPRAS'].includes(currentConfig.priorityRule) && currentConfig.mcdm) {
            const activeCriteria = Object.keys(currentConfig.mcdm.criteria)
                .filter(k => currentConfig.mcdm.criteria[k].enabled)
                .map(k => `${k}(w=${currentConfig.mcdm.criteria[k].weight}, ${currentConfig.mcdm.criteria[k].type === 'cost' ? 'min' : 'max'})`)
                .join(', ');
            ruleDisplay += ` (<code>${activeCriteria || 'None'}</code>)`;
        }

        shopTbody.innerHTML = `
            <tr>
                <td><strong>${currentConfig.simDuration} Days</strong></td>
                <td>${currentConfig.hoursPerShift} Hours</td>
                <td>${currentConfig.shiftsPerDay} Shifts</td>
                <td><span class="badge badge-primary">${currentConfig.workerProductivity}x</span></td>
                <td><span class="badge badge-danger">${(currentConfig.wastageRate * 100).toFixed(0)}%</span></td>
                <td>${ruleDisplay}</td>
                <td><span class="badge badge-success">${currentConfig.machineAssignment}</span></td>
            </tr>
        `;
    }

    // 2. Machines & Maintenance Table
    const machTbody = document.getElementById('input-machines-tbody');
    if (machTbody) {
        machTbody.innerHTML = '';
        if (currentConfig.machines.length === 0) {
            machTbody.innerHTML = `<tr><td colspan="3" style="text-align: center; color: var(--text-muted);">No resources configured.</td></tr>`;
        } else {
            currentConfig.machines.forEach(m => {
                const tr = document.createElement('tr');
                const maintSlotsStr = m.maintenance.map(ma => {
                    return `Day ${ma.day}, Shift ${ma.shift}, Hour ${ma.hour} (${ma.duration} ${ma.durationUnit})`;
                }).join('; ') || '<span style="color: var(--text-muted); font-style: italic;">None</span>';
                
                tr.innerHTML = `
                    <td><strong>${m.id}</strong></td>
                    <td>${m.name}</td>
                    <td>${maintSlotsStr}</td>
                `;
                machTbody.appendChild(tr);
            });
        }
    }

    // 3. Jobs Matrix Table
    const jobsTbody = document.getElementById('input-jobs-tbody');
    if (jobsTbody) {
        jobsTbody.innerHTML = '';
        if (currentConfig.jobTypes.length === 0) {
            jobsTbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">No job sequences configured.</td></tr>`;
        } else {
            currentConfig.jobTypes.forEach(j => {
                const tr = document.createElement('tr');
                
                // Formulate operations sequence string
                const opsListStr = j.operations.map((op, opIdx) => {
                    const routingStr = Object.keys(op.feasibleMachines).map(mId => {
                        const f = op.feasibleMachines[mId];
                        return `<strong>${mId}</strong> (PT: ${f.processTime} ${f.processTimeUnit}, ST: ${f.setupTime || 0} ${f.setupTimeUnit})`;
                    }).join(' | ');
                    return `<div style="margin-bottom: 6px; padding-bottom: 4px; border-bottom: 1px dashed var(--border-color);">
                        Process ${opIdx + 1}: <strong>${op.name}</strong> Feasible routes: [ ${routingStr} ]
                    </div>`;
                }).join('') || '<span style="color: var(--text-muted); font-style: italic;">No steps defined</span>';

                tr.innerHTML = `
                    <td><strong>${j.id}</strong></td>
                    <td>${j.name}</td>
                    <td><span class="badge badge-success">${j.demand}</span></td>
                    <td>${j.batchSize || 1}</td>
                    <td>${j.dueDate} ${j.dueDateUnit || 'mins'}</td>
                    <td><span class="badge badge-primary">P${j.priority}</span></td>
                    <td style="font-size: 0.8rem; text-align: left; line-height: 1.4;">${opsListStr}</td>
                `;
                jobsTbody.appendChild(tr);
            });
        }
    }
}

function renderDashboard(res) {
    document.getElementById('makespan-val').innerText = `${res.makespan} ${currentConfig.timeUnit}`;
    document.getElementById('flow-time-val').innerText = `${res.meanFlowTime} ${currentConfig.timeUnit}`;
    document.getElementById('tardiness-val').innerText = `${res.meanTardiness} ${currentConfig.timeUnit}`;
    document.getElementById('tardy-jobs-val').innerText = `${res.tardyJobs} / ${res.totalJobs}`;
    
    const va = parseFloat(res.valueAddingTime);
    const nva = parseFloat(res.nonValueAddingTime);
    const total = va + nva || 1;
    const vaPct = ((va / total) * 100).toFixed(1);
    const nvaPct = ((nva / total) * 100).toFixed(1);

    document.getElementById('va-val').innerText = `${va.toFixed(1)} ${currentConfig.timeUnit} (${vaPct}%)`;
    document.getElementById('nva-val').innerText = `${nva.toFixed(1)} ${currentConfig.timeUnit} (${nvaPct}%)`;

    const utilList = document.getElementById('resource-util-list');
    utilList.innerHTML = '';

    res.machineMetrics.forEach(m => {
        const item = document.createElement('div');
        item.className = 'util-item';
        item.innerHTML = `
            <div class="name">${m.name}</div>
            <div class="util-bar-container">
                <div class="util-bar" style="width: ${m.utilization}%"></div>
            </div>
            <div class="pct">${m.utilization}%</div>
        `;
        utilList.appendChild(item);
    });
}

function renderMachinesTable(metrics) {
    const tbody = document.getElementById('machines-tbody');
    tbody.innerHTML = '';
    
    metrics.forEach(m => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${m.id}</strong></td>
            <td>${m.name}</td>
            <td><span class="badge badge-success">${m.utilization}%</span></td>
            <td>${m.busy}</td>
            <td>${m.setup}</td>
            <td>${m.maintenance}</td>
            <td>${m.queueTime || '0.0'}</td>
            <td>${m.idle}</td>
            <td><span class="badge badge-primary">${m.operationsProcessed || 0}</span></td>
        `;
        tbody.appendChild(tr);
    });
}

function renderJobsPerformanceTable(metrics) {
    const tbody = document.getElementById('jobs-performance-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    
    if (!metrics || metrics.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align: center; color: var(--text-muted);">No job data available.</td></tr>`;
        return;
    }
    
    metrics.forEach(j => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${j.id}</strong></td>
            <td>${j.name}</td>
            <td><span class="badge badge-primary">${j.processed} / ${j.demand}</span></td>
            <td>${j.valueAdd}</td>
            <td>${j.nonValueAdd}</td>
            <td>${j.queueTime}</td>
            <td>${j.flowTime}</td>
            <td>${j.tardiness}</td>
            <td><span class="badge ${j.tardyCount > 0 ? 'badge-danger' : 'badge-success'}">${j.tardyCount}</span></td>
            <td><span class="badge badge-success">${j.utilization}%</span></td>
        `;
        tbody.appendChild(tr);
    });
}

function renderGanttChart(log, makespan) {
    const svgContainer = document.getElementById('gantt-chart-svg-container');
    svgContainer.innerHTML = '';

    const width = Math.max(900, window.innerWidth - 80);
    const rowHeight = 45;
    const headerHeight = 30;
    const labelWidth = 110;
    
    const machineIds = currentConfig.machines.map(m => m.id);
    const height = headerHeight + (machineIds.length * rowHeight) + 20;

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", height);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.classList.add("gantt-svg");

    const scaleX = (width - labelWidth - 40) / (makespan || 1);

    const gridGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
    const numTicks = 15;
    for (let i = 0; i <= numTicks; i++) {
        const timeVal = (makespan / numTicks) * i;
        const x = labelWidth + timeVal * scaleX;
        
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", x);
        line.setAttribute("y1", 0);
        line.setAttribute("x2", x);
        line.setAttribute("y2", height - 20);
        line.setAttribute("stroke", "rgba(0, 0, 0, 0.05)");
        line.setAttribute("stroke-dasharray", "4");
        gridGroup.appendChild(line);

        const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
        text.setAttribute("x", x);
        text.setAttribute("y", height - 5);
        text.setAttribute("fill", "var(--text-secondary)");
        text.setAttribute("font-size", "10px");
        text.setAttribute("text-anchor", "middle");
        text.textContent = `${timeVal.toFixed(0)} ${currentConfig.timeUnit}`;
        gridGroup.appendChild(text);
    }
    svg.appendChild(gridGroup);

    machineIds.forEach((mId, idx) => {
        const y = headerHeight + idx * rowHeight;
        
        const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
        text.setAttribute("x", 10);
        text.setAttribute("y", y + rowHeight / 2 + 4);
        text.setAttribute("fill", "var(--text-primary)");
        text.setAttribute("font-size", "12px");
        text.setAttribute("font-weight", "600");
        const matchM = currentConfig.machines.find(m => m.id === mId);
        text.textContent = matchM ? matchM.name : mId;
        svg.appendChild(text);

        const sep = document.createElementNS("http://www.w3.org/2000/svg", "line");
        sep.setAttribute("x1", 0);
        sep.setAttribute("y1", y + rowHeight);
        sep.setAttribute("x2", width);
        sep.setAttribute("y2", y + rowHeight);
        sep.setAttribute("stroke", "var(--border-color)");
        svg.appendChild(sep);
    });

    const tooltip = document.getElementById('gantt-tooltip');

    log.forEach(entry => {
        const mIdx = machineIds.indexOf(entry.resourceId);
        if (mIdx === -1) return;

        const y = headerHeight + mIdx * rowHeight + 8;
        const x = labelWidth + entry.start * scaleX;
        const w = (entry.end - entry.start) * scaleX;
        const h = rowHeight - 16;

        if (w <= 0) return;

        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("x", x);
        rect.setAttribute("y", y);
        rect.setAttribute("width", w);
        rect.setAttribute("height", h);
        rect.setAttribute("rx", "4");

        let color = '#0284c7';
        if (entry.type === 'setup') color = '#f97316';
        if (entry.type === 'maintenance') color = '#ef4444';
        rect.setAttribute("fill", color);
        rect.setAttribute("opacity", "0.85");
        rect.setAttribute("cursor", "pointer");
        rect.setAttribute("stroke", "rgba(255,255,255,0.2)");
        rect.setAttribute("stroke-width", "1");

        if (w > 40 && entry.type !== 'maintenance') {
            const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
            label.setAttribute("x", x + w / 2);
            label.setAttribute("y", y + h / 2 + 4);
            label.setAttribute("fill", "#fff");
            label.setAttribute("font-size", "9px");
            label.setAttribute("font-weight", "600");
            label.setAttribute("text-anchor", "middle");
            label.setAttribute("pointer-events", "none");
            label.textContent = `${entry.jobId} (B${entry.batchId})`;
            svg.appendChild(label);
        }

        rect.addEventListener('mouseenter', (e) => {
            rect.setAttribute("opacity", "1.0");
            rect.setAttribute("stroke", "var(--text-primary)");
            
            tooltip.style.display = 'block';
            tooltip.innerHTML = `
                <strong>${entry.jobName}</strong> ${entry.batchId ? `(Batch ${entry.batchId})` : ''}<br>
                Operation: ${entry.opName}<br>
                Type: <span style="text-transform: capitalize;">${entry.type}</span><br>
                Start: ${entry.start.toFixed(1)} ${currentConfig.timeUnit}<br>
                End: ${entry.end.toFixed(1)} ${currentConfig.timeUnit}<br>
                Duration: ${(entry.end - entry.start).toFixed(1)} ${currentConfig.timeUnit}
            `;
        });

        rect.addEventListener('mousemove', (e) => {
            const scrollContainer = document.querySelector('.gantt-scroll-container');
            const rectBounds = scrollContainer.getBoundingClientRect();
            tooltip.style.left = `${e.clientX - rectBounds.left + scrollContainer.scrollLeft + 15}px`;
            tooltip.style.top = `${e.clientY - rectBounds.top + 25}px`;
        });

        rect.addEventListener('mouseleave', () => {
            rect.setAttribute("opacity", "0.85");
            rect.setAttribute("stroke", "rgba(255,255,255,0.2)");
            tooltip.style.display = 'none';
        });

        svg.appendChild(rect);
    });

    svgContainer.appendChild(svg);
}

// Download native styled Excel (.xlsx) Report with full-color visual Gantt chart plots
function downloadExcelCSVReport() {
    if (!lastSimulationResults) {
        alert("Please run simulation first before downloading the report.");
        return;
    }

    const makespanVal = lastSimulationResults.makespan;
    const totalUnits = Math.ceil(makespanVal) || 1;
    const timeUnit = currentConfig.timeUnit;

    // Helper to get Excel column letter (0-indexed)
    function colName(n) {
        let s = "";
        while (n >= 0) {
            s = String.fromCharCode((n % 26) + 65) + s;
            n = Math.floor(n / 26) - 1;
        }
        return s;
    }

    // Accumulators for sheetData
    let rowsXml = "";
    let rowCounter = 1;

    function addRow(cells) {
        rowsXml += `<row r="${rowCounter}">`;
        cells.forEach((cell, cIdx) => {
            const ref = colName(cIdx) + rowCounter;
            const style = cell.style !== undefined ? ` s="${cell.style}"` : '';
            if (cell.type === 'num') {
                rowsXml += `<c r="${ref}"${style}><v>${cell.val}</v></c>`;
            } else {
                // Escaped string for XML compatibility
                const escapedVal = String(cell.val === undefined ? '' : cell.val)
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '&apos;');
                rowsXml += `<c r="${ref}"${style} t="inlineStr"><is><t>${escapedVal}</t></is></c>`;
            }
        });
        rowsXml += `</row>`;
        rowCounter++;
    }

    function addEmptyRow() {
        rowsXml += `<row r="${rowCounter}"></row>`;
        rowCounter++;
    }

    // 1. Title Rows
    addRow([
        { val: "⚙️ Flexible Job Shop Scheduler: Industrial Performance Report", style: 10 }
    ]);
    addRow([
        { val: `Generated dynamically on ${new Date().toLocaleString()}` }
    ]);
    addEmptyRow();

    // 2. KPI Cards Rows (KPI Titles in row 4, values in row 5)
    addRow([
        { val: "Makespan", style: 4 },
        { val: "Mean Flow Time", style: 4 },
        { val: "Mean Tardiness", style: 4 },
        { val: "Tardy Job Count", style: 4 }
    ]);
    addRow([
        { val: `${lastSimulationResults.makespan} ${timeUnit}`, style: 3 },
        { val: `${lastSimulationResults.meanFlowTime} ${timeUnit}`, style: 3 },
        { val: `${lastSimulationResults.meanTardiness} ${timeUnit}`, style: 3 },
        { val: `${lastSimulationResults.tardyJobs} / ${lastSimulationResults.totalJobs}`, style: 3 }
    ]);
    addEmptyRow();

    // 3. Gantt Plot Section
    addRow([
        { val: "📊 Visual Production Gantt Chart Plot", style: 10 }
    ]);
    addRow([
        { val: "Processing (P)", style: 5 },
        { val: "Setup (S)", style: 6 },
        { val: "Maintenance (M)", style: 7 },
        { val: "Idle / Standby (.)", style: 8 }
    ]);
    addEmptyRow();

    // Gantt Header
    const ganttHeaderCells = [
        { val: "Machine ID", style: 2 },
        { val: "Resource Name", style: 2 }
    ];
    for (let i = 0; i < totalUnits; i++) {
        ganttHeaderCells.push({ val: `${timeUnit === 'hours' ? 'Hr' : 'Min'} ${i}`, style: 12 });
    }
    addRow(ganttHeaderCells);

    // Gantt Rows per Machine
    currentConfig.machines.forEach(m => {
        const timeline = Array(totalUnits).fill(".");
        const cellStyleIndex = Array(totalUnits).fill(8); // Default to idle style (style 8)
        
        lastSimulationResults.ganttLog.forEach(log => {
            if (log.resourceId === m.id) {
                const startIdx = Math.max(0, Math.floor(log.start));
                const endIdx = Math.min(totalUnits - 1, Math.ceil(log.end));
                
                for (let idx = startIdx; idx <= endIdx; idx++) {
                    if (idx >= 0 && idx < totalUnits) {
                        if (log.type === 'maintenance') {
                            timeline[idx] = "M";
                            cellStyleIndex[idx] = 7; // Maint (style 7)
                        } else if (log.type === 'setup') {
                            timeline[idx] = "S";
                            cellStyleIndex[idx] = 6; // Setup (style 6)
                        } else if (log.type === 'process') {
                            timeline[idx] = "P";
                            cellStyleIndex[idx] = 5; // Process (style 5)
                        }
                    }
                }
            }
        });

        const mRowCells = [
            { val: m.id, style: 12 },
            { val: m.name, style: 12 }
        ];
        for (let i = 0; i < totalUnits; i++) {
            mRowCells.push({ val: timeline[i], style: cellStyleIndex[i] });
        }
        addRow(mRowCells);
    });
    addEmptyRow();

    // 3.5 Machine Performance Metrics Section (Excel)
    addRow([
        { val: "🖥️ Machine Performance Analysis", style: 10 }
    ]);
    addRow([
        { val: "Machine ID", style: 1 },
        { val: "Resource Name", style: 1 },
        { val: "Utilization", style: 1 },
        { val: "Value Added (Process) Time", style: 1 },
        { val: "Setup Time", style: 1 },
        { val: "Maintenance Time", style: 1 },
        { val: "Queue Wait Time", style: 1 },
        { val: "Idle Time", style: 1 },
        { val: "Operations Processed", style: 1 }
    ]);
    lastSimulationResults.machineMetrics.forEach(m => {
        addRow([
            { val: m.id, style: 9 },
            { val: m.name, style: 11 },
            { val: `${m.utilization}%`, style: 9 },
            { val: `${m.busy} ${timeUnit}`, style: 9 },
            { val: `${m.setup} ${timeUnit}`, style: 9 },
            { val: `${m.maintenance} ${timeUnit}`, style: 9 },
            { val: `${m.queueTime} ${timeUnit}`, style: 9 },
            { val: `${m.idle} ${timeUnit}`, style: 9 },
            { val: m.operationsProcessed, style: 9, type: 'num' }
        ]);
    });
    addEmptyRow();

    // 3.6 Job Type Performance Metrics Section (Excel)
    addRow([
        { val: "📦 Job Type Performance Analysis", style: 10 }
    ]);
    addRow([
        { val: "Job ID", style: 1 },
        { val: "Job Name", style: 1 },
        { val: "Demand Volume", style: 1 },
        { val: "Processed Volume", style: 1 },
        { val: "Value Added (Process) Time", style: 1 },
        { val: "Non-Value Added (Setup) Time", style: 1 },
        { val: "Queue Wait Time", style: 1 },
        { val: "Total Flow Time", style: 1 },
        { val: "Tardiness (Lateness)", style: 1 },
        { val: "Efficiency (VA / Flow %)", style: 1 }
    ]);
    lastSimulationResults.jobMetrics.forEach(j => {
        addRow([
            { val: j.id, style: 9 },
            { val: j.name, style: 11 },
            { val: j.demand, style: 9, type: 'num' },
            { val: j.processed, style: 9, type: 'num' },
            { val: `${j.valueAdd} ${timeUnit}`, style: 9 },
            { val: `${j.nonValueAdd} ${timeUnit}`, style: 9 },
            { val: `${j.queueTime} ${timeUnit}`, style: 9 },
            { val: `${j.flowTime} ${timeUnit}`, style: 9 },
            { val: `${j.tardiness} ${timeUnit}`, style: 9 },
            { val: `${j.utilization}%`, style: 9 }
        ]);
    });
    addEmptyRow();

    // 4. Shop Parameters Section
    addRow([
        { val: "A. Shop & Calendar Parameters", style: 10 }
    ]);
    addRow([
        { val: "Sim Duration", style: 1 },
        { val: "Hours Per Shift", style: 1 },
        { val: "Shifts Per Day", style: 1 },
        { val: "Worker Productivity", style: 1 },
        { val: "Wastage / Scrap Rate", style: 1 },
        { val: "Prioritisation Rule", style: 1 },
        { val: "Routing Rule", style: 1 }
    ]);
    addRow([
        { val: `${currentConfig.simDuration} Days`, style: 9 },
        { val: `${currentConfig.hoursPerShift} Hours`, style: 9 },
        { val: `${currentConfig.shiftsPerDay} Shifts`, style: 9 },
        { val: `${currentConfig.workerProductivity}x`, style: 9 },
        { val: `${(currentConfig.wastageRate * 100).toFixed(0)}%`, style: 9 },
        { val: currentConfig.priorityRule, style: 9 },
        { val: currentConfig.machineAssignment, style: 9 }
    ]);
    addEmptyRow();

    // 5. Configured Resources Section
    addRow([
        { val: "B. Configured Resources & Maintenance Windows", style: 10 }
    ]);
    addRow([
        { val: "Machine ID", style: 1 },
        { val: "Resource Name", style: 1 },
        { val: "Scheduled Downtime Windows (Day, Shift, Hour, Length)", style: 1 }
    ]);
    currentConfig.machines.forEach(m => {
        const maintStr = m.maintenance.map(ma => `[Day ${ma.day} Shift ${ma.shift} Hr ${ma.hour} for ${ma.duration} ${ma.durationUnit}]`).join('; ') || "None";
        addRow([
            { val: m.id, style: 9 },
            { val: m.name, style: 11 },
            { val: maintStr, style: 11 }
        ]);
    });
    addEmptyRow();

    // 6. Job Flexibility Matrix Section
    addRow([
        { val: "C. Job Sequences & Flexibility Matrix", style: 10 }
    ]);
    addRow([
        { val: "Job ID", style: 1 },
        { val: "Job Name", style: 1 },
        { val: "Demand", style: 1 },
        { val: "Batch Size", style: 1 },
        { val: "Due Date", style: 1 },
        { val: "Priority", style: 1 },
        { val: "Operations Sequence & Feasible Machine Speeds (Process / Setup)", style: 1 }
    ]);
    currentConfig.jobTypes.forEach(j => {
        const opsListStr = j.operations.map((op, opIdx) => {
            const routingStr = Object.keys(op.feasibleMachines).map(mId => {
                const f = op.feasibleMachines[mId];
                return `${mId} (PT: ${f.processTime} ${f.processTimeUnit}; ST: ${f.setupTime || 0} ${f.setupTimeUnit})`;
            }).join(' | ');
            return `[Process ${opIdx + 1}: ${op.name} Feasible: ${routingStr}]`;
        }).join(' ');

        addRow([
            { val: j.id, style: 9 },
            { val: j.name, style: 11 },
            { val: j.demand, style: 9, type: 'num' },
            { val: j.batchSize || 1, style: 9, type: 'num' },
            { val: j.dueDate, style: 9, type: 'num' },
            { val: `P${j.priority}`, style: 9 },
            { val: opsListStr, style: 11 }
        ]);
    });
    addEmptyRow();

    // 7. Detailed Scheduling Logs
    addRow([
        { val: "D. Detailed Scheduling Logs", style: 10 }
    ]);
    addRow([
        { val: "Resource ID", style: 1 },
        { val: "Job ID", style: 1 },
        { val: "Job Variant", style: 1 },
        { val: "Batch ID", style: 1 },
        { val: "Process/Downtime", style: 1 },
        { val: "Start Time", style: 1 },
        { val: "End Time", style: 1 },
        { val: "Duration", style: 1 },
        { val: "Event Type", style: 1 }
    ]);
    lastSimulationResults.ganttLog.forEach(log => {
        addRow([
            { val: log.resourceId, style: 9 },
            { val: log.jobId, style: 9 },
            { val: log.jobName, style: 11 },
            { val: log.batchId || '', style: 9 },
            { val: log.opName, style: 11 },
            { val: log.start.toFixed(2), style: 9, type: 'num' },
            { val: log.end.toFixed(2), style: 9, type: 'num' },
            { val: (log.end - log.start).toFixed(2), style: 9, type: 'num' },
            { val: log.type, style: 9 }
        ]);
    });

    // XML Files compilation for XLSX
    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

    const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Production Schedule" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

    const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="11"/><name val="Segoe UI"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Segoe UI"/></font>
    <font><b/><sz val="16"/><color rgb="FF0284C7"/><name val="Segoe UI"/></font>
    <font><b/><sz val="13"/><color rgb="FF0F172A"/><name val="Segoe UI"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0284C7"/><bgColor rgb="FF0284C7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF97316"/><bgColor rgb="FFF97316"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEF4444"/><bgColor rgb="FFEF4444"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor rgb="FFF1F5F9"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF0F9FF"/><bgColor rgb="FFF0F9FF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/><bgColor rgb="FF0F172A"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border/>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="13">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
    <xf numFmtId="0" fontId="1" fillId="7" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="7" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="6" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="6" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyFont="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" applyFont="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyFont="1" applyBorder="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;

    const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="14" customWidth="1"/>
    <col min="2" max="2" width="22" customWidth="1"/>
    <col min="3" max="500" width="7" customWidth="1"/>
  </cols>
  <sheetData>
    ${rowsXml}
  </sheetData>
</worksheet>`;

    // Store-mode binary ZIP compressor built directly in standard JS with 0 external dependencies!
    class TinyZip {
        constructor() {
            this.files = [];
        }
        addFile(name, content) {
            const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
            this.files.push({ name, bytes });
        }
        crc32(bytes) {
            const table = [];
            for (let i = 0; i < 256; i++) {
                let c = i;
                for (let j = 0; j < 8; j++) {
                    c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
                }
                table[i] = c;
            }
            let crc = 0 ^ (-1);
            for (let i = 0; i < bytes.length; i++) {
                crc = (crc >>> 8) ^ table[(crc ^ bytes[i]) & 0xFF];
            }
            return (crc ^ (-1)) >>> 0;
        }
        generate() {
            let offset = 0;
            const localHeaders = [];
            
            this.files.forEach(f => {
                const nameBytes = new TextEncoder().encode(f.name);
                const crc = this.crc32(f.bytes);
                
                const header = new Uint8Array(30 + nameBytes.length);
                const view = new DataView(header.buffer);
                view.setUint32(0, 0x04034b50, true);
                view.setUint16(4, 10, true);
                view.setUint16(6, 0, true);
                view.setUint16(8, 0, true); // Store
                view.setUint16(10, 0, true);
                view.setUint16(12, 0, true);
                view.setUint32(14, crc, true);
                view.setUint32(18, f.bytes.length, true);
                view.setUint32(22, f.bytes.length, true);
                view.setUint16(26, nameBytes.length, true);
                view.setUint16(28, 0, true);
                header.set(nameBytes, 30);
                
                localHeaders.push({
                    header,
                    bytes: f.bytes,
                    nameBytes,
                    crc,
                    offset
                });
                
                offset += header.length + f.bytes.length;
            });
            
            let cdSize = 0;
            const cdHeaders = [];
            localHeaders.forEach(lh => {
                const nameBytes = lh.nameBytes;
                const header = new Uint8Array(46 + nameBytes.length);
                const view = new DataView(header.buffer);
                view.setUint32(0, 0x02014b50, true);
                view.setUint16(4, 20, true);
                view.setUint16(6, 10, true);
                view.setUint16(8, 0, true);
                view.setUint16(10, 0, true);
                view.setUint16(12, 0, true);
                view.setUint16(14, 0, true);
                view.setUint32(16, lh.crc, true);
                view.setUint32(20, lh.bytes.length, true);
                view.setUint32(24, lh.bytes.length, true);
                view.setUint16(28, nameBytes.length, true);
                view.setUint16(30, 0, true);
                view.setUint16(32, 0, true);
                view.setUint16(34, 0, true);
                view.setUint16(36, 0, true);
                view.setUint32(38, 0, true);
                view.setUint32(42, lh.offset, true);
                header.set(nameBytes, 46);
                
                cdHeaders.push(header);
                cdSize += header.length;
            });
            
            const eocd = new Uint8Array(22);
            const eocdView = new DataView(eocd.buffer);
            eocdView.setUint32(0, 0x06054b50, true);
            eocdView.setUint16(4, 0, true);
            eocdView.setUint16(6, 0, true);
            eocdView.setUint16(8, this.files.length, true);
            eocdView.setUint16(10, this.files.length, true);
            eocdView.setUint32(12, cdSize, true);
            eocdView.setUint32(16, offset, true);
            eocdView.setUint16(20, 0, true);
            
            const totalLength = offset + cdSize + eocd.length;
            const zipBytes = new Uint8Array(totalLength);
            let cur = 0;
            localHeaders.forEach(lh => {
                zipBytes.set(lh.header, cur);
                cur += lh.header.length;
                zipBytes.set(lh.bytes, cur);
                cur += lh.bytes.length;
            });
            cdHeaders.forEach(cdh => {
                zipBytes.set(cdh, cur);
                cur += cdh.length;
            });
            zipBytes.set(eocd, cur);
            
            return zipBytes;
        }
    }

    // Bundle XML parts into standard .xlsx
    const zip = new TinyZip();
    zip.addFile("[Content_Types].xml", contentTypesXml);
    zip.addFile("_rels/.rels", relsXml);
    zip.addFile("xl/workbook.xml", workbookXml);
    zip.addFile("xl/_rels/workbook.xml.rels", workbookRelsXml);
    zip.addFile("xl/styles.xml", stylesXml);
    zip.addFile("xl/worksheets/sheet1.xml", worksheetXml);

    const zipBytes = zip.generate();
    const blob = new Blob([zipBytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const encodedUrl = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.setAttribute("href", encodedUrl);
    link.setAttribute("download", `Industrial_Production_Schedule_Report_${currentConfig.name.replace(/\s+/g, '_')}.xlsx`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function downloadGuidePDF() {
    const content = document.getElementById('guide-printable-content').innerHTML;
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
        alert("Pop-up blocker is preventing the PDF download. Please enable pop-ups for this site.");
        return;
    }
    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Industrial Flexible Job Shop Scheduling: Complete System Manual</title>
            <style>
                body {
                    font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
                    line-height: 1.6;
                    color: #1e293b;
                    padding: 40px;
                    max-width: 800px;
                    margin: 0 auto;
                }
                h2 {
                    color: #0284c7;
                    font-size: 1.8rem;
                    border-bottom: 2px solid #e2e8f0;
                    padding-bottom: 12px;
                    margin-bottom: 20px;
                }
                h3 {
                    color: #0369a1;
                    font-size: 1.3rem;
                    margin-top: 30px;
                    margin-bottom: 12px;
                    border-bottom: 1px dashed #cbd5e1;
                    padding-bottom: 6px;
                    page-break-after: avoid;
                }
                h4 {
                    color: #0f172a;
                    font-size: 1.05rem;
                    margin-top: 20px;
                    margin-bottom: 8px;
                    page-break-after: avoid;
                }
                p, ul, li {
                    font-size: 0.95rem;
                    margin-bottom: 12px;
                }
                ul {
                    margin-left: 20px;
                }
                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin: 20px 0;
                    font-size: 0.85rem;
                    page-break-inside: avoid;
                }
                th, td {
                    border: 1px solid #cbd5e1;
                    padding: 10px;
                    text-align: left;
                }
                th {
                    background: #f1f5f9;
                    font-weight: 600;
                }
                code {
                    font-family: Consolas, monospace;
                    background: #f8fafc;
                    padding: 2px 6px;
                    border: 1px solid #e2e8f0;
                    border-radius: 4px;
                    font-size: 0.85rem;
                }
                @media print {
                    body { padding: 20px; }
                    .no-print { display: none; }
                }
            </style>
        </head>
        <body>
            <h2>📖 Industrial Flexible Job Shop Scheduling: Complete System Manual</h2>
            <div style="font-size: 0.85rem; color: #64748b; margin-top: -15px; margin-bottom: 30px;">A comprehensive theoretical and operational reference manual for shop floor coordinators</div>
            ${content}
            <script>
                window.onload = function() {
                    window.print();
                    setTimeout(function() { window.close(); }, 500);
                };
            </script>
        </body>
        </html>
    `);
    printWindow.document.close();
}

function updateMCDMBuilderUI() {
    const listContainer = document.getElementById('mcdm-criteria-list');
    if (!listContainer) return;
    
    if (!currentConfig.mcdm) {
        currentConfig.mcdm = {
            criteria: {
                PT: { enabled: true, weight: 0.4, type: "cost" },
                ST: { enabled: false, weight: 0.1, type: "cost" },
                DD: { enabled: true, weight: 0.3, type: "cost" },
                RO: { enabled: false, weight: 0.1, type: "cost" },
                SL: { enabled: true, weight: 0.3, type: "benefit" },
                RW: { enabled: false, weight: 0.1, type: "cost" }
            }
        };
    }
    
    listContainer.innerHTML = '';
    
    // Update token active states visually
    document.querySelectorAll('.mcdm-param-token').forEach(token => {
        const param = token.getAttribute('data-param');
        const enabled = currentConfig.mcdm.criteria[param].enabled;
        if (enabled) {
            token.style.background = 'var(--primary)';
            token.style.color = 'white';
            token.style.borderColor = 'var(--primary)';
        } else {
            token.style.background = '#f8fafc';
            token.style.color = 'var(--text-primary)';
            token.style.borderColor = 'var(--border-color)';
        }
    });

    const activeParams = Object.keys(currentConfig.mcdm.criteria).filter(k => currentConfig.mcdm.criteria[k].enabled);
    
    if (activeParams.length === 0) {
        listContainer.innerHTML = '<div style="text-align: center; color: var(--text-muted); font-size: 0.78rem; padding: 10px 0;">No criteria selected. Click the tokens above to add criteria.</div>';
        const previewEl = document.getElementById('mcdm-expression-preview');
        if (previewEl) previewEl.textContent = 'None';
        const badgeEl = document.getElementById('mcdm-weight-sum-badge');
        if (badgeEl) {
            badgeEl.className = 'badge badge-danger';
            badgeEl.textContent = 'Total Weight: 0.00 (Select at least 1)';
        }
        return;
    }

    activeParams.forEach(param => {
        const item = currentConfig.mcdm.criteria[param];
        
        const row = document.createElement('div');
        row.className = 'feasible-mach-row';
        row.style.gridTemplateColumns = '1.2fr 1fr 1fr auto';
        row.style.padding = '4px 0';
        row.style.border = 'none';
        row.style.margin = '0';
        row.style.alignItems = 'center';
        row.style.gap = '8px';
        
        const labelMap = {
            PT: "PT (Process Time)",
            ST: "ST (Setup Time)",
            DD: "DD (Due Date)",
            RO: "RO (Remaining Ops)",
            SL: "SL (Slack)",
            RW: "RW (Remaining Work)"
        };
        
        row.innerHTML = `
            <div style="font-size: 0.78rem; font-weight: bold; color: var(--text-secondary);">${labelMap[param]}</div>
            <div class="input-with-unit" style="gap: 4px; align-items: center;">
                <span style="font-size: 0.75rem; color: var(--text-muted);">Weight:</span>
                <input type="number" step="0.05" min="0" max="1" value="${item.weight}" class="mcdm-weight-input" data-param="${param}" style="padding: 4px; font-size: 0.78rem;">
            </div>
            <div class="input-with-unit" style="gap: 4px; align-items: center;">
                <span style="font-size: 0.75rem; color: var(--text-muted);">Goal:</span>
                <select class="mcdm-goal-select" data-param="${param}" style="padding: 4px; font-size: 0.78rem;">
                    <option value="cost" ${item.type === 'cost' ? 'selected' : ''}>Minimise (Cost)</option>
                    <option value="benefit" ${item.type === 'benefit' ? 'selected' : ''}>Maximise (Benefit)</option>
                </select>
            </div>
            <button class="btn-delete mcdm-delete-criterion" data-param="${param}" style="padding: 4px;">❌</button>
        `;
        
        row.querySelector('.mcdm-weight-input').addEventListener('input', (e) => {
            currentConfig.mcdm.criteria[param].weight = parseFloat(e.target.value) || 0;
            updateMCDMSumAndPreview();
        });
        
        row.querySelector('.mcdm-goal-select').addEventListener('change', (e) => {
            currentConfig.mcdm.criteria[param].type = e.target.value;
            updateMCDMSumAndPreview();
        });
        
        row.querySelector('.mcdm-delete-criterion').addEventListener('click', () => {
            currentConfig.mcdm.criteria[param].enabled = false;
            updateMCDMBuilderUI();
        });
        
        listContainer.appendChild(row);
    });

    updateMCDMSumAndPreview();
}

function updateMCDMSumAndPreview() {
    if (!currentConfig.mcdm) return;
    const activeParams = Object.keys(currentConfig.mcdm.criteria).filter(k => currentConfig.mcdm.criteria[k].enabled);
    
    let totalWeight = 0;
    activeParams.forEach(p => {
        totalWeight += currentConfig.mcdm.criteria[p].weight;
    });

    const badgeEl = document.getElementById('mcdm-weight-sum-badge');
    if (badgeEl) {
        badgeEl.textContent = `Total Weight: ${totalWeight.toFixed(2)}`;
        if (Math.abs(totalWeight - 1.0) < 0.001) {
            badgeEl.className = 'badge badge-success';
            badgeEl.title = 'Weights sum perfectly to 1.0!';
        } else {
            badgeEl.className = 'badge badge-danger';
            badgeEl.title = `Weights sum to ${totalWeight.toFixed(2)}. During simulation run, they will be normalized automatically.`;
        }
    }

    const previewEl = document.getElementById('mcdm-expression-preview');
    if (previewEl) {
        const method = document.getElementById('priorityRule').value;
        const expr = activeParams.map(p => {
            const item = currentConfig.mcdm.criteria[p];
            return `${item.weight.toFixed(2)} * ${p}[${item.type === 'cost' ? 'min' : 'max'}]`;
        }).join(' + ');
        previewEl.textContent = `${method}( ${expr} )`;
    }
}
