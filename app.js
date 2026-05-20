const file1Input = document.getElementById('file1');
const file2Input = document.getElementById('file2');
const seq1Textarea = document.getElementById('seq1');
const seq2Textarea = document.getElementById('seq2');
const file1Info = document.getElementById('file1-info');
const file2Info = document.getElementById('file2-info');
const alignBtn = document.getElementById('align-btn');
const loadingDiv = document.getElementById('loading');
const resultsDiv = document.getElementById('results');
const matrixSection = document.getElementById('matrix-section');
const matrixContainer = document.getElementById('matrix-container');
const showTracebackCheckbox = document.getElementById('show-traceback');
const showScoresCheckbox = document.getElementById('show-scores');
const autoRecalcCheckbox = document.getElementById('auto-recalc');

const matchSlider = document.getElementById('match-slider');
const matchInput = document.getElementById('match-score');
const matchValue = document.getElementById('match-value');

const mismatchSlider = document.getElementById('mismatch-slider');
const mismatchInput = document.getElementById('mismatch-score');
const mismatchValue = document.getElementById('mismatch-value');

const gapSlider = document.getElementById('gap-slider');
const gapInput = document.getElementById('gap-penalty');
const gapValue = document.getElementById('gap-value');

let worker = null;
let currentResult = null;
let hasCalculated = false;
let debounceTimer = null;
const DEBOUNCE_DELAY = 300;

function initWorker() {
    if (worker) {
        worker.terminate();
    }
    worker = new Worker('worker.js');
    
    worker.onmessage = function(e) {
        const { type, progress, result, error } = e.data;
        
        if (type === 'progress') {
            updateProgress(progress);
        } else if (type === 'result') {
            hideLoading();
            displayResults(result);
            displayMatrix(result);
            currentResult = result;
            hasCalculated = true;
            alignBtn.textContent = '开始比对';
            alignBtn.disabled = false;
        } else if (type === 'error') {
            hideLoading();
            resultsDiv.innerHTML = `<div class="error">计算出错: ${error}</div>`;
            console.error(error);
            alignBtn.textContent = '开始比对';
            alignBtn.disabled = false;
        } else if (type === 'cancelled') {
            hideLoading();
            if (!hasCalculated) {
                resultsDiv.innerHTML = '<div class="placeholder">已取消计算</div>';
            }
            alignBtn.textContent = '开始比对';
            alignBtn.disabled = false;
        }
    };

    worker.onerror = function(error) {
        hideLoading();
        resultsDiv.innerHTML = `<div class="error">Worker 出错: ${error.message}</div>`;
        console.error('Worker error:', error);
        alignBtn.textContent = '开始比对';
        alignBtn.disabled = false;
    };
}

function updateProgress(progress) {
    const progressBar = document.getElementById('progress-bar');
    const progressText = document.getElementById('progress-text');
    if (progressBar && progressText) {
        progressBar.style.width = progress + '%';
        progressText.textContent = progress + '%';
    }
}

function showLoading() {
    loadingDiv.innerHTML = `
        <div style="width: 100%; max-width: 300px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;">
                <div style="display: flex; align-items: center; gap: 10px;">
                    <div class="spinner"></div>
                    <span>计算中...</span>
                </div>
                <button id="cancel-btn" class="cancel-btn">取消</button>
            </div>
            <div style="background: #e0e0e0; border-radius: 10px; height: 20px; overflow: hidden;">
                <div id="progress-bar" style="width: 0%; height: 100%; background: linear-gradient(90deg, #667eea, #764ba2); transition: width 0.3s ease;"></div>
            </div>
            <div id="progress-text" style="text-align: center; margin-top: 5px; font-weight: 600;">0%</div>
        </div>
    `;
    loadingDiv.style.display = 'flex';
    
    const cancelBtn = document.getElementById('cancel-btn');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            if (worker) {
                worker.postMessage({ type: 'cancel' });
            }
        });
    }
}

function hideLoading() {
    loadingDiv.style.display = 'none';
}

function parseFasta(content) {
    const lines = content.trim().split('\n');
    let sequence = '';
    let header = '';
    let inSequence = false;

    for (const line of lines) {
        const trimmedLine = line.trim();
        if (trimmedLine.startsWith('>')) {
            if (inSequence) break;
            header = trimmedLine.substring(1).trim();
            inSequence = true;
        } else if (inSequence && trimmedLine.length > 0) {
            sequence += trimmedLine.replace(/\s+/g, '');
        }
    }

    if (sequence.length === 0) {
        sequence = content.replace(/\s+/g, '').replace(/^>.*/gm, '');
    }

    return { header, sequence: sequence.toUpperCase() };
}

function readFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = (e) => reject(e);
        reader.readAsText(file);
    });
}

file1Input.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (file) {
        try {
            const content = await readFile(file);
            const { header, sequence } = parseFasta(content);
            seq1Textarea.value = sequence;
            file1Info.textContent = `${file.name} - ${sequence.length} 个碱基${header ? ` (${header})` : ''}`;
            updateAlignButton();
            triggerAutoRecalc();
        } catch (error) {
            file1Info.textContent = '读取文件失败';
            console.error(error);
        }
    }
});

file2Input.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (file) {
        try {
            const content = await readFile(file);
            const { header, sequence } = parseFasta(content);
            seq2Textarea.value = sequence;
            file2Info.textContent = `${file.name} - ${sequence.length} 个碱基${header ? ` (${header})` : ''}`;
            updateAlignButton();
            triggerAutoRecalc();
        } catch (error) {
            file2Info.textContent = '读取文件失败';
            console.error(error);
        }
    }
});

seq1Textarea.addEventListener('input', () => {
    updateAlignButton();
    triggerAutoRecalc();
});

seq2Textarea.addEventListener('input', () => {
    updateAlignButton();
    triggerAutoRecalc();
});

function updateAlignButton() {
    const seq1 = seq1Textarea.value.trim();
    const seq2 = seq2Textarea.value.trim();
    alignBtn.disabled = seq1.length === 0 || seq2.length === 0;
}

function syncParam(slider, input, valueDisplay) {
    const value = parseInt(slider.value);
    input.value = value;
    valueDisplay.textContent = value;
}

function syncParamFromInput(slider, input, valueDisplay) {
    let value = parseInt(input.value);
    if (isNaN(value)) value = 0;
    
    const min = parseInt(slider.min);
    const max = parseInt(slider.max);
    value = Math.max(min, Math.min(max, value));
    
    input.value = value;
    slider.value = value;
    valueDisplay.textContent = value;
}

function bindParamControls(slider, input, valueDisplay) {
    slider.addEventListener('input', () => {
        syncParam(slider, input, valueDisplay);
        triggerAutoRecalc();
    });
    
    slider.addEventListener('change', () => {
        syncParam(slider, input, valueDisplay);
        triggerAutoRecalc();
    });
    
    input.addEventListener('input', () => {
        syncParamFromInput(slider, input, valueDisplay);
        triggerAutoRecalc();
    });
    
    input.addEventListener('change', () => {
        syncParamFromInput(slider, input, valueDisplay);
        triggerAutoRecalc();
    });
}

bindParamControls(matchSlider, matchInput, matchValue);
bindParamControls(mismatchSlider, mismatchInput, mismatchValue);
bindParamControls(gapSlider, gapInput, gapValue);

function triggerAutoRecalc() {
    if (!autoRecalcCheckbox.checked) return;
    
    const seq1 = seq1Textarea.value.trim();
    const seq2 = seq2Textarea.value.trim();
    
    if (seq1.length === 0 || seq2.length === 0) return;
    
    if (debounceTimer) {
        clearTimeout(debounceTimer);
    }
    
    debounceTimer = setTimeout(() => {
        performAlignment(true);
    }, DEBOUNCE_DELAY);
}

function performAlignment(isAutoRecalc = false) {
    const seq1 = seq1Textarea.value.trim().toUpperCase();
    const seq2 = seq2Textarea.value.trim().toUpperCase();
    const matchScore = parseInt(matchInput.value);
    const mismatchScore = parseInt(mismatchInput.value);
    const gapPenalty = parseInt(gapInput.value);

    if (seq1.length === 0 || seq2.length === 0) {
        return;
    }

    const totalCells = (seq1.length + 1) * (seq2.length + 1);
    if (!isAutoRecalc && totalCells > 100000000) {
        if (!confirm(`序列较长 (${seq1.length} × ${seq2.length} = ${totalCells.toLocaleString()} 个单元格)，计算可能需要较长时间。是否继续？`)) {
            return;
        }
    }

    if (isAutoRecalc && totalCells > 1000000) {
        return;
    }

    if (!isAutoRecalc && seq1.length > 50 && seq2.length > 50) {
        if (!confirm('序列较长，矩阵显示可能会被禁用（仅显示比对结果）。是否继续？')) {
            return;
        }
    }

    if (worker) {
        worker.postMessage({ type: 'cancel' });
    }

    alignBtn.disabled = true;
    alignBtn.textContent = '计算中...';
    showLoading();
    if (!isAutoRecalc) {
        resultsDiv.innerHTML = '<div class="placeholder">正在准备计算...</div>';
    }
    matrixSection.style.display = 'none';

    initWorker();
    
    worker.postMessage({
        type: 'align',
        seq1,
        seq2,
        matchScore,
        mismatchScore,
        gapPenalty
    });
}

alignBtn.addEventListener('click', () => performAlignment(false));

function displayResults(result) {
    const matches = (result.alignment_string.match(/\|/g) || []).length;
    const mismatches = (result.alignment_string.match(/\*/g) || []).length;
    const gaps = (result.alignment_string.match(/ /g) || []).length;
    const identity = ((matches / result.aligned_seq1.length) * 100).toFixed(2);

    const wrapped1 = wrapSequence(result.aligned_seq1, 80);
    const wrappedAlign = wrapSequence(result.alignment_string, 80);
    const wrapped2 = wrapSequence(result.aligned_seq2, 80);

    let alignmentHtml = '';
    for (let i = 0; i < wrapped1.length; i++) {
        const start = i * 80 + 1;
        const end = Math.min((i + 1) * 80, result.aligned_seq1.length);
        alignmentHtml += `
            <div class="alignment-line seq1-line">Seq1: ${wrapped1[i]} ${start}-${end}</div>
            <div class="alignment-line alignment-line-middle">      ${wrappedAlign[i]}</div>
            <div class="alignment-line seq2-line">Seq2: ${wrapped2[i]}</div>
            <br>
        `;
    }

    resultsDiv.innerHTML = `
        <div class="alignment-result">
            <div class="alignment-stats">
                <div class="stat-card">
                    <div class="stat-value">${result.score}</div>
                    <div class="stat-label">比对得分</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${identity}%</div>
                    <div class="stat-label">序列一致性</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${matches}</div>
                    <div class="stat-label">匹配</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${mismatches}</div>
                    <div class="stat-label">错配</div>
                </div>
                <div class="stat-card">
                    <div class="stat-value">${gaps}</div>
                    <div class="stat-label">空位</div>
                </div>
            </div>
            <h3 style="margin-bottom: 15px; color: #1a1a2e;">比对结果</h3>
            <div class="alignment-view">
                ${alignmentHtml}
            </div>
            <div style="margin-top: 15px; font-size: 0.9rem; color: #666;">
                <span style="color: #4ade80;">| 匹配</span> | 
                <span style="color: #f87171;">* 错配</span> | 
                <span style="color: #999;">- 空位</span>
            </div>
        </div>
    `;
}

function wrapSequence(seq, width) {
    const result = [];
    for (let i = 0; i < seq.length; i += width) {
        result.push(seq.substring(i, i + width));
    }
    return result;
}

function displayMatrix(result) {
    if (result.score_matrix.length > 51 || result.score_matrix[0].length > 51) {
        matrixSection.style.display = 'none';
        return;
    }

    matrixSection.style.display = 'block';

    const pathCells = getPathCells(result.traceback_matrix);

    renderMatrix(result, pathCells);

    showTracebackCheckbox.onchange = () => renderMatrix(result, pathCells);
    showScoresCheckbox.onchange = () => renderMatrix(result, pathCells);
}

function getPathCells(tracebackMatrix) {
    const path = new Set();
    let i = tracebackMatrix.length - 1;
    let j = tracebackMatrix[0].length - 1;

    while (i > 0 || j > 0) {
        path.add(`${i},${j}`);
        if (tracebackMatrix[i][j] === 0) {
            i--;
            j--;
        } else if (tracebackMatrix[i][j] === 1) {
            i--;
        } else {
            j--;
        }
    }
    path.add('0,0');

    return path;
}

function renderMatrix(result, pathCells) {
    const showTraceback = showTracebackCheckbox.checked;
    const showScores = showScoresCheckbox.checked;

    const seq1 = result.seq1;
    const seq2 = result.seq2;
    const scoreMatrix = result.score_matrix;
    const tracebackMatrix = result.traceback_matrix;

    let html = '<table class="matrix-table"><thead><tr><th></th><th></th>';
    for (let j = 0; j < seq2.length; j++) {
        html += `<th>${seq2[j]}</th>`;
    }
    html += '</tr></thead><tbody>';

    for (let i = 0; i <= seq1.length; i++) {
        html += '<tr>';
        if (i === 0) {
            html += '<th></th>';
        } else {
            html += `<th>${seq1[i - 1]}</th>`;
        }

        for (let j = 0; j <= seq2.length; j++) {
            const isPath = pathCells.has(`${i},${j}`);
            let cellClass = 'matrix-cell';
            if (isPath) cellClass += ' cell-path';
            if (i > 0 && j > 0 && seq1[i - 1] === seq2[j - 1]) cellClass += ' cell-match';
            if (i > 0 && j > 0 && seq1[i - 1] !== seq2[j - 1]) cellClass += ' cell-mismatch';

            html += `<td class="${cellClass}">`;

            if (showScores) {
                html += `<span class="cell-score">${scoreMatrix[i][j]}</span>`;
            }

            if (showTraceback && (i > 0 || j > 0)) {
                const direction = tracebackMatrix[i][j];
                if (direction === 0) {
                    html += '<span class="cell-arrow diagonal">↖</span>';
                } else if (direction === 1) {
                    html += '<span class="cell-arrow up">↑</span>';
                } else {
                    html += '<span class="cell-arrow left">←</span>';
                }
            }

            html += '</td>';
        }
        html += '</tr>';
    }

    html += '</tbody></table>';
    matrixContainer.innerHTML = html;
}

initWorker();
