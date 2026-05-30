/**
 * MCDM and Normalization Utilities for Flexible Job Shop Scheduling
 */

// Normalization functions
export const Normalization = {
    // Vector Normalization: r_ij = x_ij / sqrt(sum(x_kj^2))
    vector(matrix, numAlternatives, numCriteria) {
        const normMatrix = Array.from({ length: numAlternatives }, () => new Array(numCriteria).fill(0));
        for (let j = 0; j < numCriteria; j++) {
            let sumSq = 0;
            for (let i = 0; i < numAlternatives; i++) {
                sumSq += matrix[i][j] * matrix[i][j];
            }
            const denom = Math.sqrt(sumSq) || 1e-9;
            for (let i = 0; i < numAlternatives; i++) {
                normMatrix[i][j] = matrix[i][j] / denom;
            }
        }
        return normMatrix;
    },

    // Linear Transformation (Max-Min):
    // Beneficial: (x_ij - min) / (max - min)
    // Non-Beneficial: (max - x_ij) / (max - min)
    linearMaxMin(matrix, numAlternatives, numCriteria, criteriaTypes) {
        const normMatrix = Array.from({ length: numAlternatives }, () => new Array(numCriteria).fill(0));
        for (let j = 0; j < numCriteria; j++) {
            let minVal = Infinity;
            let maxVal = -Infinity;
            for (let i = 0; i < numAlternatives; i++) {
                if (matrix[i][j] < minVal) minVal = matrix[i][j];
                if (matrix[i][j] > maxVal) maxVal = matrix[i][j];
            }
            const diff = (maxVal - minVal) || 1e-9;
            const isBeneficial = criteriaTypes[j] === 'benefit';

            for (let i = 0; i < numAlternatives; i++) {
                if (isBeneficial) {
                    normMatrix[i][j] = (matrix[i][j] - minVal) / diff;
                } else {
                    normMatrix[i][j] = (maxVal - matrix[i][j]) / diff;
                }
            }
        }
        return normMatrix;
    },

    // Linear Transformation (Max):
    // Beneficial: x_ij / max
    // Non-Beneficial: 1 - (x_ij / max)  or min / x_ij
    linearMax(matrix, numAlternatives, numCriteria, criteriaTypes) {
        const normMatrix = Array.from({ length: numAlternatives }, () => new Array(numCriteria).fill(0));
        for (let j = 0; j < numCriteria; j++) {
            let maxVal = -Infinity;
            let minVal = Infinity;
            for (let i = 0; i < numAlternatives; i++) {
                if (matrix[i][j] > maxVal) maxVal = matrix[i][j];
                if (matrix[i][j] < minVal) minVal = matrix[i][j];
            }
            maxVal = maxVal || 1e-9;
            const isBeneficial = criteriaTypes[j] === 'benefit';

            for (let i = 0; i < numAlternatives; i++) {
                if (isBeneficial) {
                    normMatrix[i][j] = matrix[i][j] / maxVal;
                } else {
                    normMatrix[i][j] = matrix[i][j] === 0 ? 1 : minVal / matrix[i][j];
                }
            }
        }
        return normMatrix;
    },

    // Linear Transformation (Sum): x_ij / sum(x_kj)
    linearSum(matrix, numAlternatives, numCriteria) {
        const normMatrix = Array.from({ length: numAlternatives }, () => new Array(numCriteria).fill(0));
        for (let j = 0; j < numCriteria; j++) {
            let sum = 0;
            for (let i = 0; i < numAlternatives; i++) {
                sum += matrix[i][j];
            }
            sum = sum || 1e-9;
            for (let i = 0; i < numAlternatives; i++) {
                normMatrix[i][j] = matrix[i][j] / sum;
            }
        }
        return normMatrix;
    }
};

/**
 * SAW (Simple Additive Weighting)
 */
export function solveSAW(matrix, weights, criteriaTypes) {
    const numAlternatives = matrix.length;
    const numCriteria = weights.length;
    
    // Normalize using Linear Max-Min (default for SAW)
    const norm = Normalization.linearMaxMin(matrix, numAlternatives, numCriteria, criteriaTypes);
    
    const scores = [];
    for (let i = 0; i < numAlternatives; i++) {
        let score = 0;
        for (let j = 0; j < numCriteria; j++) {
            score += norm[i][j] * weights[j];
        }
        scores.push(score);
    }
    return scores;
}

/**
 * TOPSIS Method
 */
export function solveTOPSIS(matrix, weights, criteriaTypes, normMethod = 'vector') {
    const numAlternatives = matrix.length;
    const numCriteria = weights.length;

    if (numAlternatives === 0) return [];

    // Step 1 & 2: Normalize decision matrix
    let normMatrix;
    if (normMethod === 'vector') {
        normMatrix = Normalization.vector(matrix, numAlternatives, numCriteria);
    } else if (normMethod === 'maxmin') {
        normMatrix = Normalization.linearMaxMin(matrix, numAlternatives, numCriteria, criteriaTypes);
    } else if (normMethod === 'max') {
        normMatrix = Normalization.linearMax(matrix, numAlternatives, numCriteria, criteriaTypes);
    } else {
        normMatrix = Normalization.linearSum(matrix, numAlternatives, numCriteria);
    }

    // Multiply weights
    const weightedMatrix = Array.from({ length: numAlternatives }, () => new Array(numCriteria).fill(0));
    for (let i = 0; i < numAlternatives; i++) {
        for (let j = 0; j < numCriteria; j++) {
            weightedMatrix[i][j] = normMatrix[i][j] * weights[j];
        }
    }

    // Step 3: Determine ideal best (V+) and ideal worst (V-)
    const idealBest = new Array(numCriteria).fill(0);
    const idealWorst = new Array(numCriteria).fill(0);

    for (let j = 0; j < numCriteria; j++) {
        let values = [];
        for (let i = 0; i < numAlternatives; i++) {
            values.push(weightedMatrix[i][j]);
        }
        
        const maxVal = Math.max(...values);
        const minVal = Math.min(...values);
        const isBeneficial = criteriaTypes[j] === 'benefit';

        // Note: For vector and sum normalization, direction is set here
        if (normMethod === 'vector' || normMethod === 'sum') {
            if (isBeneficial) {
                idealBest[j] = maxVal;
                idealWorst[j] = minVal;
            } else {
                idealBest[j] = minVal;
                idealWorst[j] = maxVal;
            }
        } else {
            // For maxmin and max normalization, non-beneficial criteria are already inverted, so higher is always better
            idealBest[j] = maxVal;
            idealWorst[j] = minVal;
        }
    }

    // Step 4: Calculate Euclidean distances S+ and S-
    const sPlus = new Array(numAlternatives).fill(0);
    const sMinus = new Array(numAlternatives).fill(0);

    for (let i = 0; i < numAlternatives; i++) {
        let dPlusSum = 0;
        let dMinusSum = 0;
        for (let j = 0; j < numCriteria; j++) {
            const diffPlus = weightedMatrix[i][j] - idealBest[j];
            const diffMinus = weightedMatrix[i][j] - idealWorst[j];
            dPlusSum += diffPlus * diffPlus;
            dMinusSum += diffMinus * diffMinus;
        }
        sPlus[i] = Math.sqrt(dPlusSum);
        sMinus[i] = Math.sqrt(dMinusSum);
    }

    // Step 5: Calculate performance score Pi
    const performanceScores = [];
    for (let i = 0; i < numAlternatives; i++) {
        const denom = (sPlus[i] + sMinus[i]);
        const score = denom === 0 ? 0.5 : sMinus[i] / denom;
        performanceScores.push(score);
    }

    return performanceScores;
}

/**
 * COPRAS (Complex Proportional Assessment) Method
 */
export function solveCOPRAS(matrix, weights, criteriaTypes) {
    const numAlternatives = matrix.length;
    const numCriteria = weights.length;

    if (numAlternatives === 0) return [];

    // Step 1: Normalize decision matrix using linear sum
    const norm = Normalization.linearSum(matrix, numAlternatives, numCriteria);

    // Step 2: Calculate weighted normalized decision matrix values
    const weightedMatrix = Array.from({ length: numAlternatives }, () => new Array(numCriteria).fill(0));
    for (let i = 0; i < numAlternatives; i++) {
        for (let j = 0; j < numCriteria; j++) {
            weightedMatrix[i][j] = norm[i][j] * weights[j];
        }
    }

    // Step 3: Calculate sum of beneficial (Sp) and non-beneficial (Sm) criteria
    const S_plus = new Array(numAlternatives).fill(0); // Sp
    const S_minus = new Array(numAlternatives).fill(0); // Sm

    for (let i = 0; i < numAlternatives; i++) {
        for (let j = 0; j < numCriteria; j++) {
            if (criteriaTypes[j] === 'benefit') {
                S_plus[i] += weightedMatrix[i][j];
            } else {
                S_minus[i] += weightedMatrix[i][j];
            }
        }
    }

    // Step 4: Calculate relative significance Q_i
    const Q = new Array(numAlternatives).fill(0);
    let sumSmInverse = 0;
    for (let i = 0; i < numAlternatives; i++) {
        sumSmInverse += S_minus[i] === 0 ? 0 : 1 / S_minus[i];
    }

    for (let i = 0; i < numAlternatives; i++) {
        if (S_minus[i] === 0) {
            Q[i] = S_plus[i];
        } else {
            let term = 0;
            for (let k = 0; k < numAlternatives; k++) {
                term += S_minus[k];
            }
            Q[i] = S_plus[i] + (term / (S_minus[i] * (sumSmInverse || 1)));
        }
    }

    // Step 5: Calculate utility degree N_i
    const maxQ = Math.max(...Q) || 1e-9;
    const utilityDegree = [];
    for (let i = 0; i < numAlternatives; i++) {
        utilityDegree.push(Q[i] / maxQ);
    }

    return utilityDegree;
}
