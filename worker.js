let wasmModule = null;
let isCancelled = false;

async function loadWasm() {
    if (wasmModule) return wasmModule;
    try {
        wasmModule = await import('./pkg/needleman_wunsch_wasm.js');
        return wasmModule;
    } catch (error) {
        console.warn('Worker: Wasm 模块加载失败，将使用 JavaScript 实现');
        return null;
    }
}

function alignJs(seq1, seq2, matchScore, mismatchScore, gapPenalty, onProgress) {
    const m = seq1.length;
    const n = seq2.length;
    const totalCells = (m + 1) * (n + 1);
    let processedCells = 0;
    let lastProgress = 0;

    const scoreMatrix = new Array(m + 1);
    const tracebackMatrix = new Array(m + 1);

    for (let i = 0; i <= m; i++) {
        scoreMatrix[i] = new Array(n + 1);
        tracebackMatrix[i] = new Array(n + 1);
    }

    for (let i = 0; i <= m; i++) {
        scoreMatrix[i][0] = gapPenalty * i;
        tracebackMatrix[i][0] = 1;
        processedCells++;
    }
    for (let j = 0; j <= n; j++) {
        scoreMatrix[0][j] = gapPenalty * j;
        tracebackMatrix[0][j] = 2;
        processedCells++;
    }

    for (let i = 1; i <= m; i++) {
        if (isCancelled) return null;
        
        for (let j = 1; j <= n; j++) {
            const matchMismatch = seq1[i - 1] === seq2[j - 1] ? matchScore : mismatchScore;
            const diag = scoreMatrix[i - 1][j - 1] + matchMismatch;
            const up = scoreMatrix[i - 1][j] + gapPenalty;
            const left = scoreMatrix[i][j - 1] + gapPenalty;

            const maxScore = Math.max(diag, up, left);
            scoreMatrix[i][j] = maxScore;

            if (maxScore === diag) {
                tracebackMatrix[i][j] = 0;
            } else if (maxScore === up) {
                tracebackMatrix[i][j] = 1;
            } else {
                tracebackMatrix[i][j] = 2;
            }

            processedCells++;
        }

        const progress = Math.floor((processedCells / totalCells) * 100);
        if (progress > lastProgress && progress % 5 === 0) {
            lastProgress = progress;
            if (onProgress) onProgress(progress);
        }
    }

    let aligned1 = [];
    let aligned2 = [];
    let alignment = [];
    let i = m;
    let j = n;

    while (i > 0 || j > 0) {
        if (tracebackMatrix[i][j] === 0) {
            aligned1.push(seq1[i - 1]);
            aligned2.push(seq2[j - 1]);
            alignment.push(seq1[i - 1] === seq2[j - 1] ? '|' : '*');
            i--;
            j--;
        } else if (tracebackMatrix[i][j] === 1) {
            aligned1.push(seq1[i - 1]);
            aligned2.push('-');
            alignment.push(' ');
            i--;
        } else {
            aligned1.push('-');
            aligned2.push(seq2[j - 1]);
            alignment.push(' ');
            j--;
        }
    }

    aligned1.reverse();
    aligned2.reverse();
    alignment.reverse();

    return {
        score_matrix: scoreMatrix,
        traceback_matrix: tracebackMatrix,
        aligned_seq1: aligned1.join(''),
        aligned_seq2: aligned2.join(''),
        alignment_string: alignment.join(''),
        score: scoreMatrix[m][n],
        seq1: seq1,
        seq2: seq2
    };
}

self.onmessage = async function(e) {
    const { type, seq1, seq2, matchScore, mismatchScore, gapPenalty } = e.data;

    if (type === 'cancel') {
        isCancelled = true;
        self.postMessage({ type: 'cancelled' });
        return;
    }

    if (type !== 'align') return;

    isCancelled = false;

    try {
        self.postMessage({ type: 'progress', progress: 0 });

        const wasm = await loadWasm();
        
        if (wasm && wasm.align && seq1.length <= 1000 && seq2.length <= 1000) {
            self.postMessage({ type: 'progress', progress: 50 });
            const jsonStr = wasm.align(seq1, seq2, matchScore, mismatchScore, gapPenalty);
            const result = JSON.parse(jsonStr);
            self.postMessage({ type: 'progress', progress: 100 });
            
            if (!isCancelled) {
                self.postMessage({ type: 'result', result });
            }
        } else {
            const result = alignJs(seq1, seq2, matchScore, mismatchScore, gapPenalty, (progress) => {
                if (!isCancelled) {
                    self.postMessage({ type: 'progress', progress });
                }
            });

            if (!isCancelled && result) {
                self.postMessage({ type: 'result', result });
            }
        }
    } catch (error) {
        if (!isCancelled) {
            self.postMessage({ type: 'error', error: error.message });
        }
    }
};
