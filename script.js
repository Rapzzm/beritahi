// script.js - integrated and fixed: toolbar, marker formatting, +...+/-...- sizes, paragraph-preserve, HTML allow + sanitizer,
// robust image reading (FileReader + objectURL fallback), category chips, theme, auth, storage.
// NOTE: handleArticleSubmit is defined before it's attached as an event listener to avoid ReferenceError.

document.addEventListener('DOMContentLoaded', () => {
  try {
    const STORAGE_KEY = 'beritaSaku_articles_v1';
    const AUTH_KEY = 'beritaSaku_admin_auth';
    const THEME_KEY = 'beritaSaku_theme';
    const EXTRA_CAT_KEY = 'beritaSaku_extra_categories';

    const USERS = { admin:'admin', Reyhan:'12345', Sultan:'12345', Rafif:'12345' };
    const DEFAULT_EXTRA_CATEGORIES = ['Politik','Sains','Hiburan','Pendidikan','Kesehatan','Kriminalitas','Gaya Hidup'];

    const $ = id => document.getElementById(id);

    // DOM refs
    const articleListEl = $('articleList');
    const heroArticleEl = $('heroArticle');
    const categoryFilterEl = $('categoryFilter');
    const searchInputEl = $('searchInput');
    const searchToggleBtn = $('searchToggleBtn');
    const searchContainer = $('searchContainer');
    const loadMoreBtn = $('loadMoreBtn');
    const yearEl = $('year');
    const modal = $('articleModal');
    const modalArticle = $('modalArticle');
    const closeModalBtn = $('closeModal');

    const loginBtn = $('loginBtn');
    const logoutBtn = $('logoutBtn');
    const loginModal = $('loginModal');
    const loginForm = $('loginForm');
    const closeLogin = $('closeLogin');
    const cancelLogin = $('cancelLogin');

    const adminModal = $('adminModal');
    const articleForm = $('articleForm');
    const closeAdmin = $('closeAdmin');
    const cancelAdmin = $('cancelAdmin');
    const fabAdd = $('fabAdd');

    const artCategoryContainer = $('artCategory');
    const artImageUrlEl = $('artImageUrl');
    const artImageFileEl = $('artImageFile');
    const artTitleEl = $('artTitle');
    const artContentEl = $('artContent');
    const allowHtmlEl = $('allowHtml');

    const themeToggle = $('themeToggle');

    if (yearEl) yearEl.textContent = new Date().getFullYear();

    let articles = [];
    const pageSize = 6;
    let currentPage = 1;
    let activeCategory = 'all';
    let activeSearch = '';

    const selectedCategorySet = new Set();

    function safeAdd(el, ev, fn){ if(el) el.addEventListener(ev, fn); }
    function escapeHtml(s){ if(!s) return ''; return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;'); }

    // FileReader helper + fallback
    function readFileAsDataURL(file){
      return new Promise((res, rej) => {
        try {
          const fr = new FileReader();
          fr.onload = () => res(fr.result);
          fr.onerror = (e) => rej(e);
          fr.readAsDataURL(file);
        } catch (err) {
          rej(err);
        }
      });
    }
    async function readFilesAsDataURLs(files, limit = 2){
      const list = Array.from(files || []).slice(0, limit);
      const results = [];
      for (const f of list){
        try {
          const d = await readFileAsDataURL(f);
          if (d) results.push(d);
        } catch (frErr) {
          console.warn('readFilesAsDataURLs: FileReader failed, fallback to object URL', frErr);
          try {
            const objUrl = URL.createObjectURL(f);
            results.push(objUrl);
          } catch (objErr) {
            console.warn('readFilesAsDataURLs: object URL fallback failed', objErr);
          }
        }
      }
      return results;
    }

    // hue generator
    function hueFromString(s){
      let h = 0;
      const str = String(s || '');
      for (let i = 0; i < str.length; i++){
        h = str.charCodeAt(i) + ((h << 5) - h);
      }
      return Math.abs(h) % 360;
    }

    // Sanitizer (basic allowlist)
    function sanitizeHtml(raw){
      if(!raw) return '';
      const parser = new DOMParser();
      const doc = parser.parseFromString('<div id="root">' + raw + '</div>', 'text/html');
      const root = doc.getElementById('root');

      const ALLOWED_TAGS = new Set(['P','BR','STRONG','B','EM','I','U','A','UL','OL','LI','IMG','SPAN','H1','H2','H3']);
      const ALLOWED_ATTRS = {
        'A': ['href','title','target','rel'],
        'IMG': ['src','alt','title'],
        'SPAN': ['class'],
      };

      const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null, false);
      const toRemove = [];
      while(walker.nextNode()){
        const node = walker.currentNode;
        const tag = node.tagName.toUpperCase();

        if(!ALLOWED_TAGS.has(tag)){
          const parent = node.parentNode;
          if(parent){
            const txt = doc.createTextNode(node.textContent || '');
            parent.replaceChild(txt, node);
          } else {
            toRemove.push(node);
          }
          continue;
        }

        const allowed = ALLOWED_ATTRS[tag] || [];
        const attrNames = Array.from(node.attributes || []).map(a=>a.name);
        for(const aName of attrNames){
          const low = aName.toLowerCase();
          const val = node.getAttribute(aName);
          if(low.startsWith('on')){
            node.removeAttribute(aName);
            continue;
          }
          if(!allowed.includes(aName)){
            node.removeAttribute(aName);
            continue;
          }
          if((tag === 'A') && (low === 'href')){
            try{
              const url = new URL(val, location.href);
              if(!['http:','https:','mailto:'].includes(url.protocol)){
                node.removeAttribute(aName);
              } else {
                node.setAttribute('rel','noopener noreferrer');
              }
            }catch(e){ node.removeAttribute(aName); }
          }
          if((tag === 'IMG') && (low === 'src')){
            try{
              const url = new URL(val, location.href);
              if(!['http:','https:','data:'].includes(url.protocol)){
                node.removeAttribute(aName);
              }
            }catch(e){ node.removeAttribute(aName); }
          }
        }
      }
      toRemove.forEach(n=> n.parentNode && n.parentNode.removeChild(n));
      return root.innerHTML;
    }

    // Excerpt generator
    function generateExcerpt(text){
      if(!text) return '';
      let t = String(text);
      if(/<\/?[a-z][\s\S]*>/i.test(t)){
        try { const p = new DOMParser().parseFromString(t, 'text/html'); t = p.body.textContent || ''; } catch(e){}
      } else {
        t = t.replace(/\*(?!\s)(.+?)(?!\s)\*/gs, '$1');
        t = t.replace(/_(?!\s)(.+?)(?!\s)_/gs, '$1');
        t = t.replace(/~(?!\s)(.+?)(?!\s)~/gs, '$1');
        t = t.replace(/\+(?!\s)(.+?)(?!\s)\+/gs, '$1');
        t = t.replace(/-(?!\s)(.+?)(?!\s)-/gs, '$1');
      }
      t = t.trim();
      const max = 140;
      const firstPeriod = t.indexOf('. ');
      if(firstPeriod !== -1 && firstPeriod <= max) return t.slice(0, firstPeriod+1);
      if(t.length <= max) return t;
      return t.slice(0,max).trim() + '…';
    }

    // Inline formatting for marker mode
    function renderInlineFormatting(text){
      if(!text) return '';
      let t = escapeHtml(String(text));
      t = t.replace(/\+(?!\s)(.+?)(?!\s)\+/gs, (m,p1) => `<span class="size-large">${p1}</span>`);
      t = t.replace(/-(?!\s)(.+?)(?!\s)-/gs, (m,p1) => `<span class="size-small">${p1}</span>`);
      t = t.replace(/\*(?!\s)(.+?)(?!\s)\*/gs, (m,p1) => `<strong>${p1}</strong>`);
      t = t.replace(/_(?!\s)(.+?)(?!\s)_/gs, (m,p1) => `<em>${p1}</em>`);
      t = t.replace(/~(?!\s)(.+?)(?!\s)~/gs, (m,p1) => `<u>${p1}</u>`);
      return t.replace(/\r?\n/g, '<br/>');
    }

    // Build article HTML preserving paragraphs
    function renderArticleHTML(raw, useHtml=false){
      if(!raw) return '';
      if(useHtml){
        const paras = String(raw).split(/\r?\n{2,}/).map(p => p.trim()).filter(Boolean);
        if(paras.length <= 1) return sanitizeHtml(raw);
        return paras.map(p => `<p class="article-paragraph">${sanitizeHtml(p)}</p>`).join('');
      } else {
        const paras = String(raw).split(/\r?\n{2,}/).map(p => p.replace(/^\s+|\s+$/g,''));
        return paras.map(p => `<p class="article-paragraph">${renderInlineFormatting(p)}</p>`).join('');
      }
    }

    // Editor toolbar helpers
    function getWordRangeAtCaret(textarea) {
      const val = textarea.value;
      const pos = textarea.selectionStart;
      if (pos == null) return null;
      const n = val.length;
      if (n === 0) return { start: 0, end: 0, word: '' };
      const i = Math.min(pos, n);
      let left = i - 1;
      while (left >= 0 && !/\s/.test(val.charAt(left))) left--;
      left = left + 1;
      let right = i;
      while (right < n && !/\s/.test(val.charAt(right))) right++;
      const word = val.slice(left, right);
      return { start: left, end: right, word };
    }

    function wrapOrToggle(textarea, markerOpen, markerClose = null, expandToWord=true) {
      markerClose = markerClose === null ? markerOpen : markerClose;
      textarea.focus();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      if (start == null || end == null) {
        textarea.value = textarea.value + markerOpen + markerClose;
        textarea.selectionStart = textarea.selectionEnd = textarea.value.length - markerClose.length;
        textarea.dispatchEvent(new Event('input',{bubbles:true}));
        return;
      }
      if (start === end && expandToWord) {
        const range = getWordRangeAtCaret(textarea);
        if (range && range.word) {
          const before = textarea.value.slice(0, range.start);
          const word = textarea.value.slice(range.start, range.end);
          const after = textarea.value.slice(range.end);
          if (word.startsWith(markerOpen) && word.endsWith(markerClose)) {
            const inner = word.slice(markerOpen.length, -markerClose.length);
            textarea.value = before + inner + after;
            textarea.selectionStart = range.start;
            textarea.selectionEnd = range.start + inner.length;
          } else {
            textarea.value = before + markerOpen + word + markerClose + after;
            textarea.selectionStart = range.start + markerOpen.length;
            textarea.selectionEnd = range.end + markerOpen.length;
          }
          textarea.dispatchEvent(new Event('input',{bubbles:true}));
          textarea.focus();
          return;
        }
      }
      const before = textarea.value.slice(0, start);
      const selected = textarea.value.slice(start, end);
      const after = textarea.value.slice(end);
      if (selected.startsWith(markerOpen) && selected.endsWith(markerClose)) {
        const inner = selected.slice(markerOpen.length, -markerClose.length);
        textarea.value = before + inner + after;
        textarea.selectionStart = start;
        textarea.selectionEnd = start + inner.length;
      } else {
        textarea.value = before + markerOpen + selected + markerClose + after;
        textarea.selectionStart = start + markerOpen.length;
        textarea.selectionEnd = end + markerOpen.length;
      }
      textarea.dispatchEvent(new Event('input',{bubbles:true}));
      textarea.focus();
    }

    function initEditorToolbar() {
      const boldBtn = document.getElementById('boldBtn');
      const italicBtn = document.getElementById('italicBtn');
      const underlineBtn = document.getElementById('underlineBtn');
      const sizeUpBtn = document.getElementById('sizeUpBtn');
      const sizeDownBtn = document.getElementById('sizeDownBtn');
      const textarea = document.getElementById('artContent');
      if(!textarea) return;

      if(boldBtn) safeAdd(boldBtn,'click', () => wrapOrToggle(textarea,'*','*', true));
      if(italicBtn) safeAdd(italicBtn,'click', () => wrapOrToggle(textarea,'_','_', true));
      if(underlineBtn) safeAdd(underlineBtn,'click', () => wrapOrToggle(textarea,'~','~', true));
      if(sizeUpBtn) safeAdd(sizeUpBtn,'click', () => wrapOrToggle(textarea,'+','+', true));
      if(sizeDownBtn) safeAdd(sizeDownBtn,'click', () => wrapOrToggle(textarea,'-','-', true));
    }

    function applyCategoryBadge(el, cat, variant = 'soft'){
      if(!el) return;
      const name = String(cat || 'Umum');
      el.textContent = name;
      el.classList.remove('fallback');
      const hue = hueFromString(name);
      if(variant === 'strong'){
        el.style.background = `linear-gradient(90deg, hsl(${hue} 70% 48%), hsl(${(hue+24)%360} 70% 44%))`;
        el.style.color = '#fff';
        el.style.borderColor = 'transparent';
      } else {
        el.style.background = `hsl(${hue} 70% 92%)`;
        el.style.color = `hsl(${hue} 60% 28%)`;
        el.style.borderColor = `hsl(${hue} 60% 80%)`;
      }
      el.style.padding = el.style.padding || '6px 10px';
      el.style.borderRadius = el.style.borderRadius || '999px';
      el.style.fontWeight = el.style.fontWeight || '700';
      el.style.fontSize = el.style.fontSize || '0.85rem';
      el.style.display = 'inline-block';
      el.style.whiteSpace = 'nowrap';
    }

    // storage helpers
    function getExtraCategories(){ try{ return JSON.parse(localStorage.getItem(EXTRA_CAT_KEY) || '[]'); }catch(e){ return []; } }
    function saveExtraCategories(list){ try{ localStorage.setItem(EXTRA_CAT_KEY, JSON.stringify([...new Set(list.map(c=>String(c).trim()).filter(Boolean))])); }catch(e){} }
    function ensureDefaultExtraCategories(){ const cur = getExtraCategories(); const merged = [...new Set([...(cur||[]), ...DEFAULT_EXTRA_CATEGORIES])]; saveExtraCategories(merged); }

    function loadArticles(){
      try{
        const raw = localStorage.getItem(STORAGE_KEY);
        if(raw){
          const parsed = JSON.parse(raw);
          if(Array.isArray(parsed) && parsed.length>0){
            parsed.forEach((p,i)=>{
              if(!p.excerpt) p.excerpt = generateExcerpt(p.content||'');
              if(!p.date) p.date = new Date(Date.now() - (i+1)*3600000).toISOString();
              if(!p.uploader) p.uploader='Admin';
              if(!p.categories && p.category) p.categories=[p.category];
              if(!p.categories) p.categories=['Umum'];
              if(!p.images && p.image) p.images=[p.image];
              if(!p.images) p.images=['https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=1200&auto=format&fit=crop&ixlib=rb-4.0.3&s=6'];
              if(Array.isArray(p.images)) p.images = p.images.slice(0,2);
            });
            return parsed;
          }
        }
      }catch(e){ console.warn(e); }
      return [
        { id:1, title:"Kemajuan Teknologi AI Mendorong Inovasi di Indonesia", content:"Teknologi AI terus berkembang pesat. Di Indonesia, banyak institusi pendidikan dan startup yang mulai mengadopsi AI untuk menyelesaikan persoalan nyata, dari pertanian sampai layanan kesehatan.", categories:["Teknologi"], images:["https://images.unsplash.com/photo-1518779578993-ec3579fee39f?q=80&w=1200&auto=format&fit=crop&ixlib=rb-4.0.3&s=1"], date:new Date().toISOString(), uploader:"Admin" },
        { id:2, title:"Ekonomi Global Menghadapi Tantangan Baru", content:"Berbagai negara menyesuaikan kebijakan.", categories:["Ekonomi"], images:["https://images.unsplash.com/photo-1507679799987-c73779587ccf?q=80&w=1200&auto=format&fit=crop&ixlib=rb-4.0.3&s=2"], date:new Date().toISOString(), uploader:"Admin" }
      ];
    }
    function saveArticles(){ try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(articles)); }catch(e){ console.warn(e); } }

    // populate categories
    function populateCategories(){
      if(!categoryFilterEl) return;
      categoryFilterEl.innerHTML = `<option value="all">Semua Kategori</option>`;
      const extra = getExtraCategories();
      const set = new Set();
      articles.forEach(a => (a.categories||[]).forEach(c=>set.add(c)));
      (extra||[]).forEach(c=>set.add(c));
      Array.from(set).sort().forEach(cat=>{
        const opt = document.createElement('option'); opt.value=cat; opt.textContent=cat; categoryFilterEl.appendChild(opt);
      });
    }
    if (categoryFilterEl) {
      categoryFilterEl.addEventListener('change', () => {
        activeCategory = categoryFilterEl.value || 'all';
        currentPage = 1;
        // clear any active search when switching category (optional)
        // activeSearch = '';
        // if you want search to remain, comment out the previous line
        clearAndRender();
      });
    }

    // chips UI
    function renderCategoryChips(){
      if(!artCategoryContainer) return;
      artCategoryContainer.innerHTML = '';
      const extra = getExtraCategories();
      const set = new Set();
      articles.forEach(a => (a.categories||[]).forEach(c=>set.add(c)));
      (extra||[]).forEach(c=>set.add(c));
      const cats = Array.from(set).sort();
      cats.forEach(cat=>{
        const hue = hueFromString(cat);
        const btn = document.createElement('button');
        btn.type='button'; btn.className='chip'; btn.dataset.value=cat; btn.dataset.hue=String(hue); btn.textContent=cat;
        btn.style.background = `hsl(${hue} 70% 95%)`;
        btn.style.color = `hsl(${hue} 60% 28%)`;
        btn.style.borderColor = `hsl(${hue} 60% 80%)`;
        btn.addEventListener('click', ()=>{
          if(selectedCategorySet.has(cat)) selectedCategorySet.delete(cat);
          else {
            if(selectedCategorySet.size >= 3){ alert('Pilih maksimal 3 kategori.'); return; }
            selectedCategorySet.add(cat);
          }
          updateChipVisuals();
        });
        artCategoryContainer.appendChild(btn);
      });
      const hint = document.createElement('div'); hint.className='category-chips-hint'; hint.textContent='';
      artCategoryContainer.appendChild(hint);
      updateChipVisuals();
    }
    function updateChipVisuals(){
      if(!artCategoryContainer) return;
      const chips = artCategoryContainer.querySelectorAll('.chip');
      chips.forEach(ch=>{
        const v = ch.dataset.value; const hue = Number(ch.dataset.hue||220);
        if(selectedCategorySet.has(v)){
          ch.classList.add('selected');
          ch.style.background = `linear-gradient(90deg, hsl(${hue} 70% 48%), hsl(${(hue+24)%360} 70% 44%))`;
          ch.style.color = '#fff';
          ch.style.borderColor = 'transparent';
        } else {
          ch.classList.remove('selected');
          ch.style.background = `hsl(${hue} 70% 95%)`;
          ch.style.color = `hsl(${hue} 60% 28%)`;
          ch.style.borderColor = `hsl(${hue} 60% 80%)`;
        }
      });
    }

    // render helpers
    function filteredArticles(){
      const sorted = articles.slice().sort((a,b)=> new Date(b.date) - new Date(a.date));
      return sorted.filter(a=>{
        const matchCat = activeCategory==='all' || (a.categories||[]).includes(activeCategory);
        const target = (a.title+' '+(a.excerpt||'')+' '+(a.categories||[]).join(' ')+' '+(a.content||'')).toLowerCase();
        const matchSearch = !activeSearch || target.includes(activeSearch);
        return matchCat && matchSearch;
      });
    }

    function renderHero(){
      if(!heroArticleEl) return;
      const first = filteredArticles()[0] || articles[0];
      if(!first){ heroArticleEl.innerHTML=''; return; }
      let heroCat = 'Umum';
      if(Array.isArray(first.categories) && first.categories.length>0) heroCat = first.categories[0];
      else if(first.category) heroCat = first.category;
      const heroImg = (Array.isArray(first.images) && first.images[0]) ? first.images[0] : (first.image || '');
      heroArticleEl.innerHTML = `<img id="heroImage" src="${escapeHtml(heroImg)}" alt="${escapeHtml(first.title)}" />
        <div class="meta"><div class="category">${escapeHtml(heroCat)}</div><h2 class="title clickable" id="heroTitle">${escapeHtml(first.title)}</h2><p class="excerpt clickable" id="heroExcerpt">${escapeHtml(first.excerpt||generateExcerpt(first.content))}</p></div>`;
      const heroCatEl = heroArticleEl.querySelector('.category');
      if(heroCatEl) applyCategoryBadge(heroCatEl, heroCat, 'soft');
      heroArticleEl.onclick = e=>{ if(e.target.closest('button')) return; openArticle(first.id); };
    }

    function createCard(a){
      const card = document.createElement('article'); card.className='card';
      const isAdmin = isAuth();
      const adminControlsHtml = isAdmin ? `<div class="admin-controls"><button class="btn-delete" data-id-delete="${a.id}">Hapus</button></div>` : '';
      let catsArr = [];
      if(Array.isArray(a.categories) && a.categories.length>0) catsArr = a.categories;
      else if(a.category) catsArr = [a.category];
      else catsArr = ['Umum'];
      const catLabel = catsArr.slice(0,3).join(', ');
      const thumb = (Array.isArray(a.images) && a.images[0]) ? a.images[0] : (a.image || '');
      const uploader = a.uploader || 'Admin';
      card.innerHTML = `
        <img src="${escapeHtml(thumb)}" alt="${escapeHtml(a.title)}" />
        <div class="meta">
          <span class="category">${escapeHtml(catLabel)}</span>
          <small class="uploader">${escapeHtml('oleh ' + uploader)}</small>
        </div>
        <h3 class="title clickable">${escapeHtml(a.title)}</h3>
        <p class="excerpt clickable">${escapeHtml(a.excerpt || generateExcerpt(a.content))}</p>
        <div style="margin-top:auto;"></div>
        ${adminControlsHtml}
      `;
      const catEl = card.querySelector('.category');
      if(catEl) applyCategoryBadge(catEl, catLabel, 'soft');
      card.addEventListener('click', (e)=>{ if(e.target.closest('button')) return; openArticle(a.id); });
      if(isAdmin){
        const delBtn = card.querySelector('button[data-id-delete]');
        if(delBtn) delBtn.addEventListener('click', (e)=>{ e.stopPropagation(); deleteArticle(a.id); });
      }
      return card;
    }

    function renderList(){
      if(!articleListEl) return;
      const all = filteredArticles();
      const start = (currentPage-1)*pageSize;
      const page = all.slice(start, start+pageSize);
      if(currentPage===1) articleListEl.innerHTML='';
      page.forEach(a=> articleListEl.appendChild(createCard(a)));
      if((start+pageSize)>=all.length) loadMoreBtn.style.display='none'; else loadMoreBtn.style.display='inline-block';
    }

    // openArticle uses renderArticleHTML (handles HTML-mode and marker-mode)
    function openArticle(id){
      if(!modalArticle) return;
      const art = articles.find(x=>x.id===id); if(!art) return;
      const uploader = art.uploader || 'Admin';
      let catsArr = [];
      if(Array.isArray(art.categories) && art.categories.length>0) catsArr = art.categories;
      else if(art.category) catsArr = [art.category];
      else catsArr = ['Umum'];
      const cats = catsArr.join(', ');
      const dateTime = formatDateTime(art.date);

      const useHtml = !!art.allowHtml;
      let contentHtml = renderArticleHTML(art.content || '', useHtml);

      // insert second image if available (roughly middle)
      if(Array.isArray(art.images) && art.images[1]){
        const insertImgHtml = `<div style="text-align:center;margin:14px 0"><img src="${escapeHtml(art.images[1])}" style="max-width:100%;border-radius:8px" alt="${escapeHtml(art.title)}"/></div>`;
        if(contentHtml.includes('</p>')){
          const parts = contentHtml.split('</p>');
          const mid = Math.floor(parts.length / 2);
          parts.splice(mid, 0, insertImgHtml);
          contentHtml = parts.map((part, idx) => part ? part + '</p>' : '').join('');
        } else {
          contentHtml = contentHtml + insertImgHtml;
        }
      }

      const topImage = (Array.isArray(art.images) && art.images[0]) ? art.images[0] : (art.image || '');
      modalArticle.innerHTML = `<header><div class="category-tag">${escapeHtml(cats)}</div><h2 id="modalTitle">${escapeHtml(art.title)}</h2><div class="datetime">oleh ${escapeHtml(uploader)} — ${dateTime}</div>${ topImage ? `<img src="${escapeHtml(topImage)}" style="width:100%;max-height:360px;object-fit:cover;border-radius:8px;margin-top:10px" alt="${escapeHtml(art.title)}"/>` : '' }</header><section style="margin-top:12px">${contentHtml}</section>`;
      const modalCatEl = modalArticle.querySelector('.category-tag');
      if(modalCatEl) applyCategoryBadge(modalCatEl, cats, 'strong');

      modal.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden';
    }

    // handleArticleSubmit: respects allowHtml checkbox and stores allowHtml flag + sanitized content when appropriate
    async function handleArticleSubmit(e){
      e.preventDefault();
      const title = (artTitleEl && artTitleEl.value || '').trim();
      const contentRaw = (artContentEl && artContentEl.value || '').trim();
      const selectedCategories = Array.from(selectedCategorySet);
      const allowHtml = !!(allowHtmlEl && allowHtmlEl.checked);

      if(!title){ alert('Judul wajib diisi.'); return; }
      if(!contentRaw){ alert('Konten wajib diisi.'); return; }
      if(!allowHtml && (contentRaw.includes('<')||contentRaw.includes('>'))){ alert('HTML tidak diperbolehkan kecuali centang "Izinkan HTML".'); return; }
      if(selectedCategories.length < 1){ alert('Pilih minimal 1 kategori'); return; }
      if(selectedCategories.length > 3){ alert('Pilih maksimal 3 kategori'); return; }

      // images
      const urlRaw = artImageUrlEl ? artImageUrlEl.value.trim() : '';
      let urls = [];
      if (urlRaw) urls = urlRaw.split(/\r?\n|,/).map(s => s.trim()).filter(Boolean);
      const files = artImageFileEl && artImageFileEl.files ? Array.from(artImageFileEl.files) : [];
      const images = [];
      if (files.length > 0) {
        try {
          const dataUrls = await readFilesAsDataURLs(files, 2);
          for (const d of dataUrls) {
            if (d) images.push(d);
            if (images.length >= 2) break;
          }
        } catch (err) { console.warn('error reading files', err); }
      }
      for (let i = 0; i < urls.length && images.length < 2; i++) images.push(urls[i]);
      if (images.length < 1){ alert('Harap sediakan minimal 1 gambar: masukkan URL gambar atau upload file gambar (maks 2).'); return; }

      const savedContent = allowHtml ? sanitizeHtml(contentRaw) : contentRaw;
      const newArt = {
        id: Date.now(),
        title,
        content: savedContent,
        excerpt: generateExcerpt(savedContent),
        categories: selectedCategories,
        images: images.slice(0,2),
        date: new Date().toISOString(),
        uploader: getAuthUser()||'Admin',
        allowHtml: !!allowHtml
      };
      articles.unshift(newArt);
      saveArticles();
      populateCategories();
      renderCategoryChips();
      clearAndRender();
      toggleAdmin(false);
      articleForm.reset();
      selectedCategorySet.clear();
      updateChipVisuals();
      alert('Artikel tersimpan (disimpan di browser)');
    }

    function deleteArticle(id){
      if(!isAuth()){ alert('Anda harus login'); return; }
      if(!confirm('Hapus artikel?')) return;
      articles = articles.filter(a=>a.id!==id);
      saveArticles();
      populateCategories();
      renderCategoryChips();
      clearAndRender();
    }

    function clearAndRender(){ currentPage=1; renderHero(); articleListEl.innerHTML=''; renderList(); }
    function toggleModal(show){ if(!modal) return; modal.setAttribute('aria-hidden', show ? 'false' : 'true'); document.body.style.overflow = show ? 'hidden' : ''; }
    function toggleLogin(show){ if(!loginModal) return; loginModal.setAttribute('aria-hidden', show ? 'false' : 'true'); document.body.style.overflow = show ? 'hidden' : ''; }
    function toggleAdmin(show){ if(!adminModal) return; if(show && !isAuth()){ alert('Login admin terlebih dahulu'); return; } renderCategoryChips(); adminModal.setAttribute('aria-hidden', show ? 'false' : 'true'); document.body.style.overflow = show ? 'hidden' : ''; }

    function authenticate(user,pass){ return USERS[user] && USERS[user]===pass; }
    function setAuth(user){ try{ if(user) localStorage.setItem(AUTH_KEY,user); else localStorage.removeItem(AUTH_KEY); }catch(e){} }
    function getAuthUser(){ try{ return localStorage.getItem(AUTH_KEY); }catch(e){return null} }
    function isAuth(){ return !!getAuthUser(); }
    function updateAuthUI(){ if(isAuth()){ if(loginBtn) loginBtn.style.display='none'; if(logoutBtn) logoutBtn.style.display='inline-block'; if(fabAdd) fabAdd.style.display='block'; } else { if(loginBtn) loginBtn.style.display='inline-flex'; if(logoutBtn) logoutBtn.style.display='none'; if(fabAdd) fabAdd.style.display='none'; } clearAndRender(); }

    function applyTheme(theme){ try{ if(theme==='dark'){ document.body.setAttribute('data-theme','dark'); document.documentElement.setAttribute('data-theme','dark'); if(themeToggle) themeToggle.textContent='☀️'; } else { document.body.removeAttribute('data-theme'); document.documentElement.removeAttribute('data-theme'); if(themeToggle) themeToggle.textContent='🌙'; } }catch(e){console.warn(e)} }
    function initTheme(){ try{ const saved=localStorage.getItem(THEME_KEY); if(saved==='dark'||saved==='light'){ applyTheme(saved); return; } const prefers=window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches; applyTheme(prefers?'dark':'light'); }catch(e){} }
    function toggleTheme(){ const cur = document.body.getAttribute('data-theme')==='dark' ? 'dark':'light'; const next = cur==='dark' ? 'light' : 'dark'; applyTheme(next); try{ localStorage.setItem(THEME_KEY,next);}catch(e){} }

    function getIndonesiaZoneLabel(date){ const d=date; const off=-d.getTimezoneOffset()/60; if(off===7) return 'WIB'; if(off===8) return 'WITA'; if(off===9) return 'WIT'; return null; }
    function formatDateTime(iso){ try{ const d=new Date(iso); const datePart=d.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}); const timePart=d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit',hour12:false}); const label=getIndonesiaZoneLabel(d); return label ? `${datePart}, ${timePart} ${label}` : `${datePart}, ${timePart}`; }catch(e){return iso||''} }

    // SEARCH toggle + logic
    function toggleSearch(show){
      if(!searchContainer || !searchInputEl) return;
      if(show){
        searchContainer.classList.add('search-visible');
        searchContainer.setAttribute('aria-expanded','true');
        searchInputEl.focus();
      } else {
        searchContainer.classList.remove('search-visible');
        searchContainer.setAttribute('aria-expanded','false');
        searchInputEl.value = '';
        activeSearch = '';
        clearAndRender();
      }
    }
    if(searchToggleBtn){
      searchToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isVisible = searchContainer.classList.contains('search-visible');
        toggleSearch(!isVisible);
      });
    }
    if(searchInputEl){
      safeAdd(searchInputEl,'input', ()=> {
        activeSearch = (searchInputEl.value || '').toLowerCase().trim();
        currentPage = 1;
        clearAndRender();
      });
      safeAdd(searchInputEl,'keydown', (ev)=>{
        if(ev.key === 'Escape'){ toggleSearch(false); searchToggleBtn.focus(); }
      });
      safeAdd(searchInputEl,'click', (e)=> e.stopPropagation());
    }
    document.addEventListener('click', (e)=>{
      if(!searchContainer) return;
      if(!searchContainer.contains(e.target)){
        toggleSearch(false);
      }
    });

    // wiring & events
    safeAdd(loadMoreBtn,'click', ()=>{ currentPage++; renderList(); });
    safeAdd(closeModalBtn,'click', ()=> toggleModal(false));
    safeAdd(loginBtn,'click', ()=> toggleLogin(true));
    safeAdd(closeLogin,'click', ()=> toggleLogin(false));
    safeAdd(cancelLogin,'click', ()=> toggleLogin(false));
    safeAdd(fabAdd,'click', ()=> toggleAdmin(true));
    safeAdd(closeAdmin,'click', ()=> { toggleAdmin(false); selectedCategorySet.clear(); updateChipVisuals(); });
    safeAdd(cancelAdmin,'click', ()=> { toggleAdmin(false); selectedCategorySet.clear(); updateChipVisuals(); });

    if(loginForm){
      loginForm.addEventListener('submit', e=>{
        e.preventDefault();
        const u = $('loginUsername').value.trim();
        const p = $('loginPassword').value;
        if(!u||!p){ alert('Isi username & password'); return; }
        if(authenticate(u,p)){ setAuth(u); toggleLogin(false); updateAuthUI(); $('loginUsername').value=''; $('loginPassword').value=''; alert('Berhasil login sebagai '+u); }
        else alert('Username/password salah');
      });
    }

    // attach submit handler (handleArticleSubmit is defined above)
    if(articleForm){
      articleForm.addEventListener('submit', handleArticleSubmit);
    }

    if(themeToggle) themeToggle.addEventListener('click', toggleTheme);
    if(logoutBtn) logoutBtn.addEventListener('click', ()=>{ setAuth(null); updateAuthUI(); alert('Anda telah keluar'); });

    // initial boot
    articles = loadArticles();
    ensureDefaultExtraCategories();
    populateCategories();
    renderCategoryChips();
    initEditorToolbar();
    renderHero();
    renderList();
    updateAuthUI();

    window._beritaSaku = { getArticles: () => articles, save: saveArticles, deleteArticle, getAuthUser, getExtraCategories };

  } catch (err) {
    console.error('Initialization error script.js:', err);
    alert('Terjadi error saat inisialisasi. Lihat console.');
  }
});