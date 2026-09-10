// SQLite/Node integration is kept below for a future environment with Node.js.
// Set this to true after installing Node.js and running `npm install && npm start`.
const ENABLE_SQLITE = false;

const templates = {
    tasks: { title: 'Minhas tarefas', fields: [{ label: 'Tarefa', type: 'text' }, { label: 'Responsável', type: 'text' }, { label: 'Prazo', type: 'date' }, { label: 'Status', type: 'text' }] },
    clients: { title: 'Cadastro de clientes', fields: [{ label: 'Nome', type: 'text' }, { label: 'E-mail', type: 'text' }, { label: 'Telefone', type: 'text' }, { label: 'Data de cadastro', type: 'date' }] },
    inventory: { title: 'Controle de estoque', fields: [{ label: 'Produto', type: 'text' }, { label: 'Quantidade', type: 'number' }, { label: 'Categoria', type: 'text' }, { label: 'Última atualização', type: 'date' }] },
    finance: { title: 'Controle financeiro', fields: [{ label: 'Descrição', type: 'text' }, { label: 'Valor', type: 'currency' }, { label: 'Tipo', type: 'select', options: ['Entrada', 'Saída'] }, { label: 'Data', type: 'date' }] },
    projects: { title: 'Projetos', fields: [{ label: 'Projeto', type: 'text' }, { label: 'Responsável', type: 'text' }, { label: 'Status', type: 'select', options: ['Planejamento', 'Em andamento', 'Concluído'] }, { label: 'Prazo', type: 'date' }] },
    schedule: { title: 'Agenda', fields: [{ label: 'Compromisso', type: 'text' }, { label: 'Data', type: 'date' }, { label: 'Hora', type: 'time' }, { label: 'Local', type: 'location' }] }
};
const defaultData = { title: 'Minha lista de dados', fields: [{ id: 'name', label: 'Nome', type: 'text' }, { id: 'quantity', label: 'Quantidade', type: 'number' }, { id: 'createdAt', label: 'Data de criação', type: 'date' }], records: [] };
const titleInput = document.querySelector('#table-title');
const titlePreview = document.querySelector('#title-preview');
const fieldNameInput = document.querySelector('#field-name');
const fieldTypeInput = document.querySelector('#field-type');
const fieldList = document.querySelector('#field-list');
const tableHead = document.querySelector('#data-table thead');
const tableBody = document.querySelector('#data-table tbody');
const recordCount = document.querySelector('#record-count');
const toast = document.querySelector('#toast');
const searchInput = document.querySelector('#search-records');
const filterField = document.querySelector('#filter-field');
const filterValue = document.querySelector('#filter-value');
const sortSelect = document.querySelector('#sort-records');
const undoButton = document.querySelector('#undo-action');
const redoButton = document.querySelector('#redo-action');
let workspaces = [];
let activeWorkspaceId = '';
let history = [];
let redoHistory = [];
let modalAction = null;
const actionModal = document.querySelector('#action-modal');
const helpModal = document.querySelector('#help-modal');
const modalTitle = document.querySelector('#modal-title');
const modalMessage = document.querySelector('#modal-message');
const modalInput = document.querySelector('#modal-input');
const modalInputLabel = document.querySelector('#modal-input-label');
const modalType = document.querySelector('#modal-type');
const modalTypeLabel = document.querySelector('#modal-type-label');
const modalOptions = document.querySelector('#modal-options');
const modalOptionsLabel = document.querySelector('#modal-options-label');
const modalRequired = document.querySelector('#modal-required');
const modalRequiredLabel = document.querySelector('#modal-required-label');
const importModal = document.querySelector('#import-modal');
let pendingImport = null;
let pendingBackup = null;
const authScreen = document.querySelector('#auth-screen');
const authForm = document.querySelector('#auth-form');
const authToggle = document.querySelector('#auth-toggle');
const authError = document.querySelector('#auth-error');
let authMode = 'login';
let authToken = localStorage.getItem('fluxo-token') || '';

async function apiRequest(path, options = {}) {
    const response = await fetch(path, { ...options, headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}), ...(options.headers || {}) } });
    const body = response.status === 204 ? null : await response.json();
    if (!response.ok) throw new Error(body?.error || 'Não foi possível concluir a operação.');
    return body;
}

function makeId() { return `${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function activeData() { return workspaces.find((workspace) => workspace.id === activeWorkspaceId); }
function dataSnapshot() { return JSON.stringify(activeData()); }
function saveState() { localStorage.setItem('fluxo-workspaces', JSON.stringify(workspaces)); localStorage.setItem('fluxo-active-workspace', activeWorkspaceId); document.querySelector('.save-status').innerHTML = '<i></i> Salvo localmente'; if (ENABLE_SQLITE) { const data = activeData(); if (authToken && data) apiRequest(`/api/workspaces/${data.id}`, { method: 'PUT', body: JSON.stringify(data) }).then(() => { document.querySelector('.save-status').innerHTML = '<i></i> Salvo no SQLite'; }).catch(() => { document.querySelector('.save-status').innerHTML = '<i></i> Erro ao salvar'; }); } }
async function loadState() {
    if (!ENABLE_SQLITE) {
        try {
            const saved = JSON.parse(localStorage.getItem('fluxo-workspaces'));
            if (Array.isArray(saved)) workspaces = saved;
            else { const oldData = JSON.parse(localStorage.getItem('fluxo-data')); workspaces = [{ id: makeId(), name: oldData?.title || 'Meu workspace', ...(oldData?.fields ? oldData : structuredClone(defaultData)) }]; }
        } catch (error) { workspaces = [{ id: makeId(), name: 'Meu workspace', ...structuredClone(defaultData) }]; }
        activeWorkspaceId = localStorage.getItem('fluxo-active-workspace') || workspaces[0]?.id || '';
        if (!activeData()) activeWorkspaceId = workspaces[0]?.id || '';
        return;
    }
    const result = await apiRequest('/api/workspaces'); workspaces = result.workspaces || []; activeWorkspaceId = localStorage.getItem('fluxo-active-workspace') || workspaces[0]?.id || ''; if (!activeData()) activeWorkspaceId = workspaces[0]?.id || '';
}
function showToast(message) { toast.textContent = message; toast.classList.add('show'); clearTimeout(showToast.timeout); showToast.timeout = setTimeout(() => toast.classList.remove('show'), 2600); }
function openActionModal({ title, message, input = false, inputLabel = 'Nome', inputValue = '', typePicker = false, typeValue = 'text', optionsPicker = false, optionsValue = '', requiredPicker = false, requiredValue = false, confirmText = 'Confirmar', onConfirm }) {
    modalAction = onConfirm;
    modalTitle.textContent = title;
    modalMessage.textContent = message;
    modalInputLabel.textContent = inputLabel;
    modalInput.value = inputValue;
    modalInput.classList.toggle('hidden', !input);
    modalInputLabel.classList.toggle('hidden', !input);
    modalType.value = typeValue;
    modalType.classList.toggle('hidden', !typePicker);
    modalTypeLabel.classList.toggle('hidden', !typePicker);
    modalOptions.value = optionsValue;
    modalOptions.classList.toggle('hidden', !optionsPicker);
    modalOptionsLabel.classList.toggle('hidden', !optionsPicker);
    modalRequired.checked = requiredValue;
    modalRequiredLabel.classList.toggle('hidden', !requiredPicker);
    document.querySelector('#modal-confirm').textContent = confirmText;
    actionModal.classList.add('open');
    actionModal.setAttribute('aria-hidden', 'false');
    if (input) setTimeout(() => modalInput.focus(), 50);
}
function closeActionModal() { actionModal.classList.remove('open'); actionModal.setAttribute('aria-hidden', 'true'); modalAction = null; }
function pushHistory() { history.push(dataSnapshot()); redoHistory = []; if (history.length > 20) history.shift(); undoButton.disabled = false; redoButton.disabled = true; }
function renderWorkspaceSelect() { const options = workspaces.map((workspace) => `<option value="${workspace.id}">${escapeHtml(workspace.name)}</option>`).join(''); const select = document.querySelector('#workspace-select'); const profileSelect = document.querySelector('#profile-workspace'); select.innerHTML = options; profileSelect.innerHTML = options; select.value = activeWorkspaceId; profileSelect.value = activeWorkspaceId; }

function renderFields() {
    const data = activeData();
    fieldList.innerHTML = data.fields.map((field) => `<div class="field-chip" draggable="true" data-field-id="${field.id}" title="Duplo clique para renomear"><span class="drag-handle" aria-hidden="true">⋮⋮</span><span class="field-label-text">${escapeHtml(field.label)}</span><small>${typeLabel(field.type)}</small><button class="edit-field" type="button" data-field-id="${field.id}" aria-label="Editar ${escapeHtml(field.label)}">✎</button><button class="remove-field" type="button" data-field-id="${field.id}" aria-label="Remover ${escapeHtml(field.label)}">×</button></div>`).join('');
    fieldList.querySelectorAll('.remove-field').forEach((button) => button.addEventListener('click', () => removeField(button.dataset.fieldId)));
    fieldList.querySelectorAll('.edit-field').forEach((button) => button.addEventListener('click', () => editField(button.dataset.fieldId)));
    fieldList.querySelectorAll('.field-label-text').forEach((label) => label.addEventListener('dblclick', () => editField(label.closest('.field-chip').dataset.fieldId)));
    fieldList.querySelectorAll('.field-chip').forEach((chip) => {
        chip.addEventListener('dragstart', (event) => { chip.classList.add('dragging'); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', chip.dataset.fieldId); });
        chip.addEventListener('dragover', (event) => { event.preventDefault(); if (!chip.classList.contains('dragging')) chip.classList.add('drag-over'); });
        chip.addEventListener('dragleave', () => chip.classList.remove('drag-over'));
        chip.addEventListener('drop', (event) => { event.preventDefault(); const draggedId = event.dataTransfer.getData('text/plain'); if (draggedId !== chip.dataset.fieldId) reorderFields(draggedId, chip.dataset.fieldId); });
        chip.addEventListener('dragend', () => fieldList.querySelectorAll('.field-chip').forEach((item) => item.classList.remove('dragging', 'drag-over')));
    });
}
function renderFieldControl(field, value) {
    const safeValue = escapeAttribute(value);
    if (field.type === 'textarea') return `<textarea class="record-input" data-field-id="${field.id}" aria-label="${escapeAttribute(field.label)}">${safeValue}</textarea>`;
    if (field.type === 'checkbox') return `<label class="checkbox-control"><input type="checkbox" ${value === 'true' ? 'checked' : ''} data-field-id="${field.id}" aria-label="${escapeAttribute(field.label)}"><span></span></label>`;
    if (field.type === 'select') return `<select class="record-input" data-field-id="${field.id}" aria-label="${escapeAttribute(field.label)}"><option value="">Selecione...</option>${(field.options || ['Opção 1', 'Opção 2', 'Opção 3']).map((option) => `<option value="${escapeAttribute(option)}" ${value === option ? 'selected' : ''}>${escapeHtml(option)}</option>`).join('')}</select>`;
    if (field.type === 'file') return `<label class="file-control"><span>${safeValue || 'Selecionar arquivo'}</span><input type="file" data-field-id="${field.id}" aria-label="${escapeAttribute(field.label)}"></label>`;
    const inputType = { currency: 'number', percent: 'number', location: 'text' }[field.type] || field.type;
    const step = field.type === 'currency' || field.type === 'percent' ? ' step="0.01"' : '';
    return `<input class="record-input" type="${inputType}"${step} value="${safeValue}" data-field-id="${field.id}" aria-label="${escapeAttribute(field.label)}">`;
}
function renderTable() {
    const data = activeData();
    const search = searchInput.value.trim().toLowerCase();
    const selectedFilter = filterField.value;
    const filterText = filterValue.value.trim().toLowerCase();
    let records = data.records.filter((record) => {
        const matchesSearch = !search || data.fields.some((field) => String(record[field.id] || '').toLowerCase().includes(search));
        const matchesFilter = !selectedFilter || !filterText || String(record[selectedFilter] || '').toLowerCase().includes(filterText);
        return matchesSearch && matchesFilter;
    });
    if (sortSelect.value) records.sort((a, b) => String(a[sortSelect.value] || '').localeCompare(String(b[sortSelect.value] || ''), 'pt-BR', { numeric: true }));
    tableHead.innerHTML = `<tr>${data.fields.map((field) => `<th>${escapeHtml(field.label)}</th>`).join('')}<th aria-label="Ações"></th></tr>`;
    const hasFilter = search || (selectedFilter && filterText);
    tableBody.innerHTML = records.length ? records.map((record) => `<tr data-record-id="${record.id}">${data.fields.map((field) => `<td>${renderFieldControl(field, record[field.id] || '')}</td>`).join('')}<td class="row-actions"><button class="duplicate-record" type="button" data-record-id="${record.id}" aria-label="Duplicar registro">＋</button><button class="delete-record" type="button" data-record-id="${record.id}" aria-label="Excluir registro">×</button></td></tr>`).join('') : `<tr><td class="empty-state" colspan="${data.fields.length + 1}"><strong>${hasFilter ? 'Nenhum resultado encontrado' : 'Nenhum registro ainda'}</strong>${hasFilter ? 'Tente mudar os filtros.' : 'Clique em “Novo registro” para começar a preencher sua tabela.'}</td></tr>`;
    tableBody.querySelectorAll('input, select, textarea').forEach((input) => input.addEventListener('change', updateRecord));
    tableBody.querySelectorAll('.delete-record').forEach((button) => button.addEventListener('click', () => removeRecord(button.dataset.recordId)));
    tableBody.querySelectorAll('.duplicate-record').forEach((button) => button.addEventListener('click', () => duplicateRecord(button.dataset.recordId)));
    recordCount.textContent = `${records.length}${search ? ` de ${data.records.length}` : ''} ${records.length === 1 ? 'registro' : 'registros'}`;
    renderSummary();
    renderMobileRecords(records);
}
function renderMobileRecords(records) { const data = activeData(); const container = document.querySelector('#mobile-records'); container.innerHTML = records.map((record) => `<article class="mobile-record-card"><div class="mobile-record-head"><strong>${escapeHtml(record[data.fields[0]?.id] || 'Registro sem nome')}</strong><div><button class="duplicate-record" type="button" data-record-id="${record.id}" aria-label="Duplicar registro">＋</button><button class="delete-record" type="button" data-record-id="${record.id}" aria-label="Excluir registro">×</button></div></div>${data.fields.slice(1).map((field) => `<label><small>${escapeHtml(field.label)}</small>${renderFieldControl(field, record[field.id] || '')}</label>`).join('')}</article>`).join(''); container.querySelectorAll('input, select, textarea').forEach((input) => input.addEventListener('change', updateRecord)); container.querySelectorAll('.delete-record').forEach((button) => button.addEventListener('click', () => removeRecord(button.dataset.recordId))); container.querySelectorAll('.duplicate-record').forEach((button) => button.addEventListener('click', () => duplicateRecord(button.dataset.recordId))); }
function renderSummary() { const data = activeData(); const numbers = data.fields.filter((field) => ['number', 'currency', 'percent'].includes(field.type)).map((field) => ({ field, total: data.records.reduce((sum, record) => sum + (Number(record[field.id]) || 0), 0) })); const totalValues = data.records.length * data.fields.length; const filledValues = data.records.reduce((total, record) => total + data.fields.filter((field) => String(record[field.id] || '').trim()).length, 0); const completion = totalValues ? Math.round((filledValues / totalValues) * 100) : 0; document.querySelector('#data-summary').innerHTML = `<div><small>Registros</small><strong>${data.records.length}</strong></div>${numbers.map((item) => `<div><small>Total ${escapeHtml(item.field.label)}</small><strong>${item.total.toLocaleString('pt-BR')}</strong></div>`).join('')}<div><small>Campos</small><strong>${data.fields.length}</strong></div>`; document.querySelector('#dashboard-records').textContent = data.records.length; document.querySelector('#dashboard-fields').textContent = data.fields.length; document.querySelector('#dashboard-completion').textContent = `${completion}%`; document.querySelector('#completion-chart').style.setProperty('--completion', `${completion}%`); }
function updateSortOptions() { const currentSort = sortSelect.value; const currentFilter = filterField.value; const options = activeData().fields.map((field) => `<option value="${field.id}">${escapeHtml(field.label)}</option>`).join(''); sortSelect.innerHTML = '<option value="">Ordenar registros</option>' + options; filterField.innerHTML = '<option value="">Todos os campos</option>' + options; sortSelect.value = currentSort; filterField.value = currentFilter; }
function refresh() { const hasWorkspace = Boolean(activeData()); document.querySelector('#workspace').classList.toggle('no-workspaces', !hasWorkspace); renderWorkspaceSelect(); if (!hasWorkspace) return; const data = activeData(); titleInput.value = data.title; titlePreview.textContent = data.title; updateSortOptions(); renderFields(); renderTable(); }
function addField() { const label = fieldNameInput.value.trim(); if (!activeData()) { showToast('Crie um workspace antes de adicionar campos.'); return; } if (!label) { showToast('Digite um nome para o campo.'); fieldNameInput.focus(); return; } const data = activeData(); if (data.fields.some((field) => field.label.toLowerCase() === label.toLowerCase())) { showToast('Esse campo já existe na tabela.'); return; } pushHistory(); const field = { id: makeId(), label, type: fieldTypeInput.value, options: fieldTypeInput.value === 'select' ? ['Opção 1', 'Opção 2', 'Opção 3'] : undefined, required: false }; data.fields.push(field); data.records.forEach((record) => { record[field.id] = ''; }); fieldNameInput.value = ''; refresh(); saveState(); fieldNameInput.focus(); }
function editField(fieldId) { const data = activeData(); const field = data.fields.find((item) => item.id === fieldId); openActionModal({ title: 'Editar campo', message: 'Atualize nome, tipo, opções e regras sem perder os registros.', input: true, inputLabel: 'Nome do campo', inputValue: field.label, typePicker: true, typeValue: field.type, optionsPicker: field.type === 'select', optionsValue: (field.options || []).join(', '), requiredPicker: true, requiredValue: Boolean(field.required), confirmText: 'Salvar alterações', onConfirm: (label, type) => { if (!label) return; if (data.fields.some((item) => item.id !== fieldId && item.label.toLowerCase() === label.toLowerCase())) { showToast('Esse nome já existe.'); return; } pushHistory(); field.label = label; field.type = type; field.required = modalRequired.checked; field.options = type === 'select' ? modalOptions.value.split(',').map((item) => item.trim()).filter(Boolean) : undefined; if (type === 'select' && !field.options.length) field.options = ['Opção 1', 'Opção 2', 'Opção 3']; refresh(); saveState(); showToast('Campo atualizado.'); } }); }
function removeField(fieldId) { const data = activeData(); if (data.fields.length === 1) { showToast('A tabela precisa ter pelo menos um campo.'); return; } const field = data.fields.find((item) => item.id === fieldId); openActionModal({ title: 'Remover campo?', message: `O campo “${field.label}” e todos os valores desta coluna serão removidos.`, confirmText: 'Remover campo', onConfirm: () => { pushHistory(); data.fields = data.fields.filter((item) => item.id !== fieldId); data.records.forEach((record) => delete record[fieldId]); refresh(); saveState(); } }); }
function reorderFields(draggedId, targetId) { const data = activeData(); const from = data.fields.findIndex((field) => field.id === draggedId); const to = data.fields.findIndex((field) => field.id === targetId); if (from < 0 || to < 0) return; pushHistory(); const [field] = data.fields.splice(from, 1); data.fields.splice(to, 0, field); refresh(); saveState(); showToast('Ordem dos campos atualizada.'); }
function addRecord() { pushHistory(); const record = { id: makeId() }; activeData().fields.forEach((field) => { record[field.id] = ''; }); activeData().records.push(record); refresh(); saveState(); tableBody.querySelector(`tr[data-record-id="${record.id}"] input`)?.focus(); }
function updateRecord(event) { const record = activeData().records.find((item) => item.id === event.target.closest('[data-record-id]').dataset.recordId); const field = activeData().fields.find((item) => item.id === event.target.dataset.fieldId); const value = field.type === 'checkbox' ? String(event.target.checked) : field.type === 'file' ? (event.target.files[0]?.name || record[field.id] || '') : event.target.value; if (field.required && !value.trim()) { event.target.classList.add('invalid-field'); showToast(`Preencha o campo obrigatório “${field.label}”.`); return; } event.target.classList.remove('invalid-field'); if (record[field.id] !== value) { pushHistory(); record[field.id] = value; saveState(); renderSummary(); if (field.type === 'file') renderTable(); } }
function removeRecord(recordId) { openActionModal({ title: 'Excluir registro?', message: 'Esse registro será removido da tabela. Esta ação pode ser desfeita.', confirmText: 'Excluir registro', onConfirm: () => { pushHistory(); activeData().records = activeData().records.filter((record) => record.id !== recordId); refresh(); saveState(); } }); }
function duplicateRecord(recordId) { pushHistory(); const original = activeData().records.find((record) => record.id === recordId); activeData().records.push({ ...structuredClone(original), id: makeId() }); refresh(); saveState(); showToast('Registro duplicado.'); }
function createWorkspace() { openActionModal({ title: 'Criar workspace', message: 'Dê um nome para organizar este novo conjunto de dados.', input: true, inputLabel: 'Nome do workspace', inputValue: 'Novo workspace', confirmText: 'Criar workspace', onConfirm: async (name) => { if (!name) return; if (!ENABLE_SQLITE) { const workspace = { id: makeId(), name, ...structuredClone(defaultData), title: name }; workspaces.push(workspace); activeWorkspaceId = workspace.id; history = []; refresh(); saveState(); showToast('Workspace criado localmente.'); return; } try { const result = await apiRequest('/api/workspaces', { method: 'POST', body: JSON.stringify({ name, ...structuredClone(defaultData), title: name }) }); workspaces.push(result.workspace); activeWorkspaceId = result.workspace.id; history = []; refresh(); showToast('Workspace criado no SQLite.'); } catch (error) { showToast(error.message); } } }); }
function deleteWorkspace() { if (!activeData()) return; openActionModal({ title: 'Excluir workspace?', message: `O workspace “${activeData().name}” e seus dados serão removidos.`, confirmText: 'Excluir workspace', onConfirm: async () => { if (!ENABLE_SQLITE) { workspaces = workspaces.filter((workspace) => workspace.id !== activeWorkspaceId); activeWorkspaceId = workspaces[0]?.id || ''; history = []; refresh(); saveState(); return; } try { await apiRequest(`/api/workspaces/${activeWorkspaceId}`, { method: 'DELETE' }); workspaces = workspaces.filter((workspace) => workspace.id !== activeWorkspaceId); activeWorkspaceId = workspaces[0]?.id || ''; history = []; refresh(); } catch (error) { showToast(error.message); } } }); }
function applyTemplate() { const key = document.querySelector('#template-select').value; if (!key) return; const template = templates[key]; openActionModal({ title: 'Aplicar modelo?', message: 'Os campos e registros atuais serão substituídos pelo modelo escolhido.', confirmText: 'Aplicar modelo', onConfirm: () => { pushHistory(); const data = activeData(); data.title = template.title; data.fields = template.fields.map((field) => ({ ...field, id: makeId() })); data.records = []; refresh(); saveState(); document.querySelector('#template-select').value = ''; showToast('Modelo aplicado.'); } }); }
function undo() { if (!history.length) return; if (activeData()) redoHistory.push(dataSnapshot()); const previous = JSON.parse(history.pop()); workspaces = workspaces.some((workspace) => workspace.id === previous.id) ? workspaces.map((workspace) => workspace.id === previous.id ? previous : workspace) : [...workspaces, previous]; activeWorkspaceId = previous.id; undoButton.disabled = !history.length; redoButton.disabled = false; refresh(); saveState(); showToast('Última alteração desfeita.'); }
function redo() { if (!redoHistory.length) return; history.push(dataSnapshot()); const next = JSON.parse(redoHistory.pop()); workspaces = workspaces.map((workspace) => workspace.id === next.id ? next : workspace); undoButton.disabled = false; redoButton.disabled = !redoHistory.length; refresh(); saveState(); showToast('Alteração refeita.'); }
function importFile(event) { const file = event.target.files[0]; if (!file || !window.XLSX) return; const reader = new FileReader(); reader.onload = (loadEvent) => { try { const workbook = XLSX.read(loadEvent.target.result, { type: 'array' }); const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: '' }); pendingImport = rows; const previewRows = rows.slice(0, 4); document.querySelector('#import-message').textContent = `${rows.length - 1} linhas encontradas em “${file.name}”. Confira uma prévia antes de substituir os dados atuais.`; document.querySelector('#import-preview').innerHTML = `<table>${previewRows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</table>`; importModal.classList.add('open'); importModal.setAttribute('aria-hidden', 'false'); } catch (error) { showToast('Não foi possível ler esse arquivo.'); } }; reader.readAsArrayBuffer(file); event.target.value = ''; }
function importRows(rows) { const headerIndex = rows.findIndex((row) => row.some((cell) => String(cell).trim())); if (headerIndex < 0) return; const headers = rows[headerIndex].map((header, index) => String(header || `Campo ${index + 1}`).trim()); pushHistory(); const data = activeData(); data.fields = headers.map((label, index) => ({ id: makeId(), label, type: inferType(rows.slice(headerIndex + 1).map((row) => row[index])) })); data.records = rows.slice(headerIndex + 1).filter((row) => row.some((cell) => String(cell).trim())).map((row) => { const record = { id: makeId() }; data.fields.forEach((field, index) => { record[field.id] = String(row[index] ?? ''); }); return record; }); refresh(); saveState(); showToast(`${data.records.length} registros importados.`); }
function inferType(values) { if (values.length && values.every((value) => !isNaN(Number(value)) && String(value).trim() !== '')) return 'number'; if (values.length && values.every((value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value)))) return 'date'; return 'text'; }
function exportExcel() { if (!window.XLSX) return showToast('A biblioteca de Excel ainda está carregando.'); const data = activeData(); const headers = data.fields.map((field) => field.label); const rows = data.records.map((record) => data.fields.map((field) => record[field.id] || '')); const worksheet = XLSX.utils.aoa_to_sheet([[data.title], [], headers, ...rows]); const lastColumn = String.fromCharCode(65 + data.fields.length - 1); worksheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: data.fields.length - 1 } }]; worksheet['!autofilter'] = { ref: `A3:${lastColumn}${Math.max(4, rows.length + 3)}` }; worksheet['!cols'] = data.fields.map((field) => ({ wch: Math.max(16, Math.min(28, field.label.length + 7)) })); worksheet['A1'].s = { font: { name: 'Arial', sz: 18, bold: true, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: '171717' } } }; headers.forEach((_, index) => { worksheet[XLSX.utils.encode_cell({ r: 2, c: index })].s = { font: { name: 'Arial', sz: 10, bold: true, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: '333333' } } }; }); rows.forEach((row, rowIndex) => row.forEach((_, columnIndex) => { worksheet[XLSX.utils.encode_cell({ r: rowIndex + 3, c: columnIndex })].s = { fill: { fgColor: { rgb: rowIndex % 2 ? 'F2F2F2' : 'FFFFFF' } } }; })); const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, worksheet, 'Dados'); XLSX.writeFile(workbook, `${safeFileName(data.title)}.xlsx`); showToast('Arquivo Excel exportado.'); }
function exportPdf() { const data = activeData(); if (!window.jspdf || !data.records.length) return showToast(data.records.length ? 'A biblioteca de PDF ainda está carregando.' : 'Adicione pelo menos um registro para exportar.'); const { jsPDF } = window.jspdf; const pdf = new jsPDF({ orientation: data.fields.length > 5 ? 'landscape' : 'portrait' }); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(19); pdf.text(data.title, 14, 18); pdf.autoTable({ startY: 27, head: [data.fields.map((field) => field.label)], body: data.records.map((record) => data.fields.map((field) => record[field.id] || '')), headStyles: { fillColor: [23, 23, 23], textColor: [255, 255, 255] }, alternateRowStyles: { fillColor: [242, 242, 242] }, styles: { fontSize: 9, cellPadding: 4 } }); pdf.save(`${safeFileName(data.title)}.pdf`); showToast('Arquivo PDF exportado.'); }
function safeFileName(value) { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'dados-fluxo'; }
function typeLabel(type) { return { text: 'texto', number: 'número', date: 'data', time: 'hora', 'datetime-local': 'data e hora', currency: 'moeda', percent: '%', email: 'e-mail', tel: 'telefone', url: 'URL', checkbox: 'sim / não', select: 'lista', textarea: 'texto longo', file: 'arquivo', color: 'cor', location: 'localização' }[type] || 'texto'; }
function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#039;', '"': '&quot;' }[character])); }
function escapeAttribute(value) { return escapeHtml(value); }

titleInput.addEventListener('input', (event) => { const data = activeData(); data.title = event.target.value || 'Sem título'; titlePreview.textContent = data.title; saveState(); });
document.querySelector('#add-field').addEventListener('click', addField);
fieldNameInput.addEventListener('keydown', (event) => { if (event.key === 'Enter') addField(); });
document.querySelector('#add-record').addEventListener('click', addRecord);
document.querySelector('#export-excel').addEventListener('click', exportExcel);
document.querySelector('#export-pdf').addEventListener('click', exportPdf);
document.querySelector('#new-workspace').addEventListener('click', createWorkspace);
document.querySelector('#delete-workspace').addEventListener('click', deleteWorkspace);
document.querySelector('#workspace-select').addEventListener('change', (event) => { activeWorkspaceId = event.target.value; history = []; refresh(); saveState(); });
document.querySelector('#profile-workspace').addEventListener('change', (event) => { activeWorkspaceId = event.target.value; history = []; refresh(); saveState(); });
document.querySelector('#apply-template').addEventListener('click', applyTemplate);
document.querySelector('#import-file').addEventListener('change', importFile);
searchInput.addEventListener('input', renderTable);
filterField.addEventListener('change', renderTable);
filterValue.addEventListener('input', renderTable);
document.querySelector('#clear-filters').addEventListener('click', () => { searchInput.value = ''; filterField.value = ''; filterValue.value = ''; sortSelect.value = ''; renderTable(); });
sortSelect.addEventListener('change', renderTable);
undoButton.addEventListener('click', undo);
document.querySelector('#theme-toggle').addEventListener('click', () => { document.body.classList.toggle('dark-mode'); localStorage.setItem('fluxo-theme', document.body.classList.contains('dark-mode') ? 'dark' : 'light'); });
document.querySelector('#profile-undo').addEventListener('click', undo);
document.querySelector('#profile-redo').addEventListener('click', redo);
document.querySelector('#profile-new-workspace').addEventListener('click', createWorkspace);
document.querySelector('#profile-delete-workspace').addEventListener('click', deleteWorkspace);
document.querySelector('#empty-create-workspace').addEventListener('click', createWorkspace);
document.querySelector('#redo-action').addEventListener('click', redo);
document.querySelector('#modal-cancel').addEventListener('click', closeActionModal);
document.querySelector('#modal-confirm').addEventListener('click', () => { const action = modalAction; const value = modalInput.value.trim(); const type = modalType.value; closeActionModal(); if (action) action(value, type); });
document.querySelector('#modal-input').addEventListener('keydown', (event) => { if (event.key === 'Enter') document.querySelector('#modal-confirm').click(); });
actionModal.addEventListener('click', (event) => { if (event.target === actionModal) closeActionModal(); });
document.querySelector('#cancel-import').addEventListener('click', () => { pendingImport = null; pendingBackup = null; importModal.classList.remove('open'); importModal.setAttribute('aria-hidden', 'true'); });
document.querySelector('#confirm-import').addEventListener('click', () => { if (pendingBackup && activeData()) { pushHistory(); const data = activeData(); data.title = pendingBackup.title || pendingBackup.name; data.fields = pendingBackup.fields; data.records = pendingBackup.records; refresh(); saveState(); showToast('Backup restaurado.'); } else if (pendingImport) importRows(pendingImport); pendingImport = null; pendingBackup = null; importModal.classList.remove('open'); importModal.setAttribute('aria-hidden', 'true'); });
importModal.addEventListener('click', (event) => { if (event.target === importModal) document.querySelector('#cancel-import').click(); });
const profilePanel = document.querySelector('#profile-panel');
const profileBackdrop = document.querySelector('#profile-backdrop');
function toggleProfile(force) { const open = force ?? !profilePanel.classList.contains('open'); profilePanel.classList.toggle('open', open); profileBackdrop.classList.toggle('open', open); profilePanel.setAttribute('aria-hidden', String(!open)); }
document.querySelector('#profile-button').addEventListener('click', () => toggleProfile());
document.querySelector('#sidebar-profile-button').addEventListener('click', () => toggleProfile());
const moreMenuButton = document.querySelector('#more-menu-button');
const moreMenu = document.querySelector('#more-menu');
moreMenuButton.addEventListener('click', () => { const open = moreMenu.hasAttribute('hidden'); moreMenu.toggleAttribute('hidden', !open); moreMenuButton.setAttribute('aria-expanded', String(open)); });
document.querySelector('#backup-data').addEventListener('click', () => { if (!activeData()) return showToast('Não há workspace para exportar.'); const blob = new Blob([JSON.stringify(activeData(), null, 2)], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `${safeFileName(activeData().name)}-backup.json`; link.click(); URL.revokeObjectURL(link.href); moreMenu.setAttribute('hidden', ''); moreMenuButton.setAttribute('aria-expanded', 'false'); showToast('Backup exportado.'); });
document.querySelector('#restore-backup').addEventListener('click', () => { document.querySelector('#backup-file').click(); moreMenu.setAttribute('hidden', ''); moreMenuButton.setAttribute('aria-expanded', 'false'); });
document.querySelector('#backup-file').addEventListener('change', (event) => { const file = event.target.files[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => { try { const backup = JSON.parse(reader.result); if (!backup.name || !Array.isArray(backup.fields) || !Array.isArray(backup.records)) throw new Error('Formato inválido'); pendingBackup = backup; document.querySelector('#import-message').textContent = `O backup “${backup.name}” contém ${backup.fields.length} campos e ${backup.records.length} registros. Ele substituirá os dados atuais deste workspace.`; document.querySelector('#import-preview').innerHTML = `<div class="backup-preview"><strong>${escapeHtml(backup.title || backup.name)}</strong><span>${backup.fields.length} campos · ${backup.records.length} registros</span></div>`; importModal.classList.add('open'); importModal.setAttribute('aria-hidden', 'false'); } catch (error) { showToast('Esse arquivo não é um backup válido do Integra Dados.'); } }; reader.readAsText(file); event.target.value = ''; });
document.querySelector('#reload-data').addEventListener('click', async () => { if (!ENABLE_SQLITE) { await loadState(); refresh(); showToast('Dados recarregados.'); } else { try { await loadState(); refresh(); showToast('Dados recarregados do SQLite.'); } catch (error) { showToast(error.message); } } moreMenu.setAttribute('hidden', ''); moreMenuButton.setAttribute('aria-expanded', 'false'); });
document.querySelector('#menu-delete-workspace').addEventListener('click', () => { moreMenu.setAttribute('hidden', ''); moreMenuButton.setAttribute('aria-expanded', 'false'); deleteWorkspace(); });
document.querySelector('#close-profile').addEventListener('click', () => toggleProfile(false));
profileBackdrop.addEventListener('click', () => toggleProfile(false));
document.querySelector('#how-it-works-link').addEventListener('click', (event) => { event.preventDefault(); helpModal.classList.add('open'); helpModal.setAttribute('aria-hidden', 'false'); });
document.querySelector('#close-help').addEventListener('click', () => { helpModal.classList.remove('open'); helpModal.setAttribute('aria-hidden', 'true'); });
helpModal.addEventListener('click', (event) => { if (event.target === helpModal) { helpModal.classList.remove('open'); helpModal.setAttribute('aria-hidden', 'true'); } });
document.addEventListener('click', (event) => { if (!event.target.closest('.more-menu-wrap')) { moreMenu.setAttribute('hidden', ''); moreMenuButton.setAttribute('aria-expanded', 'false'); } });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') { toggleProfile(false); helpModal.classList.remove('open'); helpModal.setAttribute('aria-hidden', 'true'); moreMenu.setAttribute('hidden', ''); } });
function setAuthMode(mode) { authMode = mode; const register = mode === 'register'; document.querySelector('#auth-title').textContent = register ? 'Crie sua conta.' : 'Entre para continuar.'; document.querySelector('#auth-description').textContent = register ? 'Crie seu espaço seguro para organizar automações.' : 'Salve seus workspaces e dados com segurança no SQLite.'; document.querySelector('#auth-name').classList.toggle('hidden', !register); document.querySelector('#auth-name-label').classList.toggle('hidden', !register); document.querySelector('#auth-name').required = register; document.querySelector('#auth-submit').textContent = register ? 'Criar conta' : 'Entrar'; authToggle.textContent = register ? 'Já tenho uma conta' : 'Ainda não tenho uma conta'; authError.textContent = ''; }
function showAuthenticatedApp() { authScreen.classList.add('authenticated'); document.querySelector('.app-shell').classList.add('authenticated'); }
authToggle.addEventListener('click', () => setAuthMode(authMode === 'login' ? 'register' : 'login'));
authForm.addEventListener('submit', async (event) => { event.preventDefault(); authError.textContent = ''; const payload = { name: document.querySelector('#auth-name').value, email: document.querySelector('#auth-email').value, password: document.querySelector('#auth-password').value }; try { const result = await apiRequest(authMode === 'login' ? '/api/auth/login' : '/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }); authToken = result.token; localStorage.setItem('fluxo-token', authToken); await loadState(); showAuthenticatedApp(); refresh(); } catch (error) { authError.textContent = error.message; } });
async function startApplication() { if (!authToken) return; try { await apiRequest('/api/auth/me'); await loadState(); showAuthenticatedApp(); refresh(); } catch (error) { authToken = ''; localStorage.removeItem('fluxo-token'); } }
if (localStorage.getItem('fluxo-theme') === 'dark') document.body.classList.add('dark-mode');
setAuthMode('login');
if (ENABLE_SQLITE) startApplication();
else { authScreen.classList.add('authenticated'); document.querySelector('.app-shell').classList.add('authenticated'); loadState().then(refresh); }
