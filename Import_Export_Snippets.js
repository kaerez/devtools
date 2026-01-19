// Import_Export_Snippets.js
// DevTools Snippets Import/Export (Chrome 2024+)
// by Erez Kalman https://www.github.com/kaerez/devtools
// MIT License
// Run in DevTools-on-DevTools (undock DevTools, then F12/Cmd+Opt+I/Ctrl+Shift+I)
(async function() {
  if (!UI?.panels?.sources) {
    try {
      await UI?.InspectorView?.InspectorView?.instance?.()?.showPanel?.('sources');
      await new Promise(r => setTimeout(r, 500));
    } catch {}
  }

  const getProject = () => {
    const ws = UI?.panels?.sources?.workspace;
    if (!ws) return null;
    return ws.projects().find(p => p.id?.() === 'snippet://');
  };

  const project = getProject();
  if (!project) {
    alert('Run this in DevTools-on-DevTools:\n1. Undock DevTools\n2. Press F12 or Cmd+Opt+I or Ctrl+Shift+I\n3. Open the Sources tab\n4. Run this snippet there');
    return;
  }

  const getAllSnippets = async () => {
    const uiSourceCodes = project.uiSourceCodes?.() || [];
    return Promise.all([...uiSourceCodes].map(async (usc) => ({
      name: usc.name?.(),
      content: (await usc.requestContentData?.())?.text || ''
    })));
  };

  const createSnippet = async (name, content) => {
    let finalName = name;
    let counter = 1;
    while (project.uiSourceCodeForURL?.('snippet:///' + encodeURIComponent(finalName))) {
      finalName = `${name} #${counter}`;
      counter++;
    }
    if (finalName !== name) {
      console.warn(`"${name}" exists, importing as "${finalName}"`);
    }
    const usc = await project.createFile('', '', content);
    await usc.rename(finalName);
    return finalName;
  };

  const w = window.open('', '', 'width=500,height=600');
  w.document.title = 'Snippets Import/Export';
  w.document.body.innerHTML = `
    <style>
      * { box-sizing: border-box; font-family: system-ui, sans-serif; }
      body { margin: 0; padding: 16px; background: #1e1e1e; color: #ccc; }
      h2 { margin: 0 0 8px; color: #fff; font-size: 14px; }
      section { background: #2d2d2d; padding: 12px; border-radius: 6px; margin-bottom: 12px; }
      button { background: #0e639c; color: #fff; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer; margin: 4px 4px 4px 0; }
      button:hover { background: #1177bb; }
      button.danger { background: #c33; }
      button.danger:hover { background: #e44; }
      .drop-zone { border: 2px dashed #555; padding: 24px; text-align: center; border-radius: 6px; margin: 8px 0; }
      .drop-zone.dragover { border-color: #0e639c; background: #0e639c22; }
      .drop-zone input { display: none; }
      .snippet-list { max-height: 200px; overflow-y: auto; font-size: 12px; margin-top: 8px; }
      .snippet-item { padding: 4px 8px; background: #3c3c3c; margin: 2px 0; border-radius: 3px; display: flex; justify-content: space-between; align-items: center; }
      .snippet-item a { color: #6cb6ff; text-decoration: none; }
      .snippet-item a:hover { text-decoration: underline; }
      .status { font-size: 12px; color: #6a6; margin-top: 8px; }
      .count { color: #888; font-size: 12px; margin-left: 8px; }
    </style>
    <section>
      <h2>Export Snippets <span class="count" id="count"></span></h2>
      <button id="exportAll">Export All (JSON)</button>
      <button id="exportIndividual">Export Individual Files</button>
      <div class="snippet-list" id="snippetList"></div>
    </section>
    <section>
      <h2>Import Snippets</h2>
      <div class="drop-zone" id="dropZone">
        <p>Drop files here or click to select</p>
        <p style="font-size: 12px; color: #888;">Accepts: .js files, exported JSON, or devtools-snippets JSON</p>
        <input type="file" id="fileInput" multiple accept=".js,.json,.txt">
      </div>
      <div class="status" id="importStatus"></div>
    </section>
    <section>
      <h2>Danger Zone</h2>
      <button class="danger" id="deleteAll">Delete All Snippets</button>
    </section>
  `;

  const $ = (sel) => w.document.querySelector(sel);
  const snippetList = $('#snippetList');
  const countEl = $('#count');
  const importStatus = $('#importStatus');
  const dropZone = $('#dropZone');
  const fileInput = $('#fileInput');

  const refresh = async () => {
    const snippets = await getAllSnippets();
    countEl.textContent = `(${snippets.length})`;
    snippetList.innerHTML = snippets.map(s => {
      const blob = new Blob([s.content], { type: 'text/javascript' });
      const url = URL.createObjectURL(blob);
      const safeName = s.name.replace(/[^a-z0-9._-]/gi, '_');
      const fileName = safeName.endsWith('.js') ? safeName : safeName + '.js';
      return `<div class="snippet-item"><span>${s.name}</span><a href="${url}" download="${fileName}">⬇</a></div>`;
    }).join('');
  };

  $('#exportAll').onclick = async () => {
    const snippets = await getAllSnippets();
    if (!snippets.length) { alert('No snippets to export'); return; }
    const blob = new Blob([JSON.stringify({ snippets }, null, 2)], { type: 'application/json' });
    const a = w.document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `chrome-snippets-${snippets.length}-${new Date().toISOString().replace(/[:.]/g, '')}.json`;
    a.click();
  };

  $('#exportIndividual').onclick = async () => {
    const links = snippetList.querySelectorAll('a');
    if (!links.length) { alert('No snippets to export'); return; }
    for (const a of links) { a.click(); await new Promise(r => setTimeout(r, 200)); }
  };

  const importFiles = async (files) => {
    let imported = 0, errors = [];
    for (const file of files) {
      try {
        const text = await file.text();
        try {
          const data = JSON.parse(text);
          const items = data.snippets || data.scriptSnippets || (Array.isArray(data) ? data : [data]);
          for (const item of items) {
            if (item.name && item.content !== undefined) { await createSnippet(item.name, item.content); imported++; }
          }
        } catch { await createSnippet(file.name, text); imported++; }
      } catch (e) { errors.push(`${file.name}: ${e.message}`); }
    }
    importStatus.textContent = `Imported ${imported} snippet(s).${errors.length ? ` Errors: ${errors.join(', ')}` : ''} Refresh Snippets panel to see changes.`;
    await refresh();
  };

  fileInput.onchange = (e) => importFiles(e.target.files);
  dropZone.onclick = () => fileInput.click();
  dropZone.ondragover = (e) => { e.preventDefault(); dropZone.classList.add('dragover'); };
  dropZone.ondragleave = () => dropZone.classList.remove('dragover');
  dropZone.ondrop = (e) => { e.preventDefault(); dropZone.classList.remove('dragover'); importFiles(e.dataTransfer.files); };

  $('#deleteAll').onclick = async () => {
    const snippets = await getAllSnippets();
    if (!snippets.length) { alert('No snippets to delete'); return; }
    if (!confirm(`Delete all ${snippets.length} snippets?\n\nThis cannot be undone. Export first!`)) return;
    for (const usc of project.uiSourceCodes?.() || []) { await project.deleteFile(usc); }
    importStatus.textContent = 'All snippets deleted.';
    await refresh();
  };

  await refresh();
  w.setInterval(refresh, 3000);
})();
