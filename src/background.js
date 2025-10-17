


// Batch size for processing
const BATCH_SIZE = 10;

// Fixed category set to prevent folder fragmentation
const ALLOWED_CATEGORIES = [
  'DSA & Algorithms',
  'Video Tutorials',
  'Development Tools',
  'AI & Machine Learning',
  'Coding Practice',
  'Documentation',
  'Coding Tutorials',
  'Articles & Blogs',
  'Q&A & Forums',
  'Research Papers',
  'Cloud & DevOps',
  'Frontend',
  'Backend',
  'Other'
];

// Domain-level rules (expands as needed)
const DOMAIN_RULES = {
  'youtube.com': 'Video Tutorials',
  'youtu.be': 'Video Tutorials',
  'developer.mozilla.org': 'Documentation',
  'docs.github.com': 'Documentation',
  'docs.python.org': 'Documentation',
  'readthedocs.io': 'Documentation',
  'github.com': 'Development Tools',
  'gist.github.com': 'Development Tools',
  'stackoverflow.com': 'Q&A & Forums',
  'superuser.com': 'Q&A & Forums',
  'serverfault.com': 'Q&A & Forums',
  'leetcode.com': 'Coding Practice',
  'hackerrank.com': 'Coding Practice',
  'codechef.com': 'Coding Practice',
  'codeforces.com': 'Coding Practice',
  'kaggle.com': 'AI & Machine Learning',
  'arxiv.org': 'Research Papers',
  'huggingface.co': 'AI & Machine Learning',
  'pytorch.org': 'AI & Machine Learning',
  'tensorflow.org': 'AI & Machine Learning',
  'medium.com': 'Articles & Blogs',
  'dev.to': 'Articles & Blogs',
  'hackernoon.com': 'Articles & Blogs',
  'towardsdatascience.com': 'AI & Machine Learning',
  'aws.amazon.com': 'Cloud & DevOps',
  'cloud.google.com': 'Cloud & DevOps',
  'kubernetes.io': 'Cloud & DevOps',
  'docker.com': 'Cloud & DevOps'
};

// Keyword/path rules
const KEYWORD_RULES = [
  [/\b(dsa|algorithm|data structure|sorting|searching|tree|graph)\b/i, 'DSA & Algorithms'],
  [/\b(video|youtube|playlist|watch|tutorial video)\b/i, 'Video Tutorials'],
  [/\b(doc|docs|reference|api|guide|manual|documentation)\b/i, 'Documentation'],
  [/\b(tutorial|how to|walkthrough|step by step)\b/i, 'Coding Tutorials'],
  [/\b(blog|article|write up|post|medium)\b/i, 'Articles & Blogs'],
  [/\b(ai|ml|machine learning|deep learning|nlp|cv|neural network|gpt|llm)\b/i, 'AI & Machine Learning'],
  [/\b(leetcode|hackerrank|codeforces|codesignal|codechef|competitive)\b/i, 'Coding Practice'],
  [/\b(stack overflow|q&a|question|forum|stackoverflow)\b/i, 'Q&A & Forums'],
  [/\b(arxiv|paper|pdf|research|journal)\b/i, 'Research Papers'],
  [/\b(devops|kubernetes|docker|terraform|aws|gcp|azure|cloud|cicd|jenkins)\b/i, 'Cloud & DevOps'],
  [/\b(frontend|css|html|react|vue|svelte|tailwind|angular|next)\b/i, 'Frontend'],
  [/\b(backend|api|node|express|spring|django|flask|fastapi|rest|graphql)\b/i, 'Backend'],
  [/\b(tool|utility|cli|sdk|library|plugin|extension|package)\b/i, 'Development Tools']
];

// ===== UTILITY FUNCTIONS =====

function getDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function fingerprint(bookmark) {
  // Stable fingerprint ignoring query/fragment
  try {
    const u = new URL(bookmark.url);
    u.search = '';
    u.hash = '';
    const base = `${getDomain(bookmark.url)}|${u.pathname}|${(bookmark.title || '').toLowerCase()}`;
    // Simple 32-bit hash
    let h = 2166136261;
    for (let i = 0; i < base.length; i++) {
      h ^= base.charCodeAt(i);
      h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
    }
    return `fp_${(h >>> 0).toString(36)}`;
  } catch {
    return `fp_${bookmark.id}`;
  }
}

function truncate(s, n) {
  s = s || '';
  return s.length > n ? s.slice(0, n) : s;
}

function trimUrl(u, n) {
  try {
    const url = new URL(u);
    url.search = '';
    url.hash = '';
    const s = url.toString();
    return s.length > n ? s.slice(0, n) : s;
  } catch {
    return truncate(u || '', n);
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ===== STORAGE FUNCTIONS =====

function saveAnalysisToStorage(bookmark, data) {
  const fp = fingerprint(bookmark);
  const domain = getDomain(bookmark.url);
  const payload = {
    [`category_${bookmark.id}`]: data.category,
    [`importance_${bookmark.id}`]: data.importance,
    [fp]: { 
      category: data.category, 
      importance: data.importance
    },
    [`domain_${domain}_category`]: data.category // domain memory
  };
  return chrome.storage.local.set(payload);
}

// ===== HEURISTIC CLASSIFICATION =====

function heuristicCategorize(bookmark, storage) {
  const url = bookmark.url || '';
  const title = (bookmark.title || '').toLowerCase();
  const domain = getDomain(url);

  // Reuse fingerprint cache
  const fp = fingerprint(bookmark);
  const fpHit = storage[fp];
  if (fpHit && fpHit.category) {
    return { ...fpHit, confidence: 0.99 };
  }

  // Domain memory
  const domainCat = storage[`domain_${domain}_category`];
  if (domainCat) {
    return { category: domainCat, importance: 6, confidence: 0.95 };
  }

  // Domain rules
  if (DOMAIN_RULES[domain]) {
    return { category: DOMAIN_RULES[domain], importance: 6, confidence: 0.9 };
  }

  // Keyword rules (title + url)
  const hay = `${title} ${url.toLowerCase()}`;
  for (const [rx, cat] of KEYWORD_RULES) {
    if (rx.test(hay)) {
      return { category: cat, importance: 6, confidence: 0.8 };
    }
  }

  // Default
  return { category: 'Other', importance: 5, confidence: 0.4 };
}

// ===== CATEGORY NORMALIZATION =====

function normalizeCategory(category) {
  const c = (category || '').toLowerCase().trim();

  // Synonyms map
  const MAP = new Map([
    ['ai/ml', 'AI & Machine Learning'],
    ['ai & ml', 'AI & Machine Learning'],
    ['ml', 'AI & Machine Learning'],
    ['machine learning', 'AI & Machine Learning'],
    ['algorithms', 'DSA & Algorithms'],
    ['data structures', 'DSA & Algorithms'],
    ['dsa', 'DSA & Algorithms'],
    ['tools', 'Development Tools'],
    ['utilities', 'Development Tools'],
    ['videos', 'Video Tutorials'],
    ['youtube', 'Video Tutorials'],
    ['docs', 'Documentation'],
    ['reference', 'Documentation'],
    ['guides', 'Documentation'],
    ['articles', 'Articles & Blogs'],
    ['blogs', 'Articles & Blogs'],
    ['blog', 'Articles & Blogs'],
    ['q&a', 'Q&A & Forums'],
    ['stack overflow', 'Q&A & Forums'],
    ['papers', 'Research Papers'],
    ['devops', 'Cloud & DevOps'],
    ['cloud', 'Cloud & DevOps'],
    ['practice', 'Coding Practice'],
    ['competitive programming', 'Coding Practice']
  ]);

  for (const [k, v] of MAP.entries()) {
    if (c === k || c.includes(k)) return v;
  }

  // Exact match?
  const exact = ALLOWED_CATEGORIES.find(x => x.toLowerCase() === c);
  if (exact) return exact;

  // Fuzzy startsWith
  for (const cat of ALLOWED_CATEGORIES) {
    if (cat.toLowerCase().startsWith(c)) return cat;
  }

  return 'Other';
}

// ===== AI CLASSIFICATION (CATEGORY + IMPORTANCE ONLY) =====

async function classifyWithAIInBatches(bookmarks) {
  const batchSize = BATCH_SIZE;
  for (let i = 0; i < bookmarks.length; i += batchSize) {
    const batch = bookmarks.slice(i, i + batchSize);
    const list = batch.map((b, idx) => ({ 
      i: idx + 1, 
      t: truncate(b.title, 80), 
      u: trimUrl(b.url, 120) 
    }));
    
    const payload = {
      allowed: ALLOWED_CATEGORIES,
      items: list
    };

    const prompt = [
      'You are a bookmark classifier.',
      'Return a JSON object with a property "results" as an array.',
      'For each input item, return: { "i": <index>, "c": <category from allowed>, "p": <importance 1-10> }',
      'No explanations. Use allowed categories only.',
      JSON.stringify(payload)
    ].join('\n');

    try {
      const res = await callAIJSON(prompt, 400); // Reduced from 600
      const results = res.results || [];
      
      for (let j = 0; j < batch.length; j++) {
        const itemRes = results.find(r => r.i === j + 1);
        let category = 'Other', importance = 5;
        
        if (itemRes) {
          category = normalizeCategory(itemRes.c);
          importance = Math.min(10, Math.max(1, parseInt(itemRes.p) || 5));
        }
        
        await saveAnalysisToStorage(batch[j], { category, importance });
      }

      chrome.runtime.sendMessage({ 
        action: 'progress', 
        processed: i + batch.length, 
        total: bookmarks.length 
      }).catch(() => {});
      
      await sleep(300);
    } catch (error) {
      console.error('Batch classification failed:', error);
      // Fallback to individual processing
      for (const b of batch) {
        await processBookmarkFallback(b);
      }
    }
  }
}

// ===== AI API HELPERS =====

async function callAIJSON(prompt, maxTokens = 400) {
  const body = {
    model: MODEL,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.1,
    max_tokens: maxTokens,
    response_format: { type: 'json_object' }
  };

  const res = await fetch(API_ENDPOINT, {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json', 
      'Authorization': `Bearer ${API_KEY}` 
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const error = await res.text();
    console.error('API Error:', error);
    throw new Error('API failed');
  }

  const data = await res.json();
  console.log(`Tokens used: ${data.usage?.total_tokens || 'N/A'}`);
  const txt = data.choices?.[0]?.message?.content?.trim() || '{}';

  try {
    return JSON.parse(txt);
  } catch {
    // Minimal fixer if model added text; extract last JSON object
    const m = txt.match(/\{[\s\S]*\}$/);
    return m ? JSON.parse(m[0]) : { results: [] };
  }
}

// Fallback: Process single bookmark (only if batch fails)
async function processBookmarkFallback(bookmark) {
  try {
    const prompt = `Analyze: "${bookmark.title}" ${bookmark.url}
Return JSON: { "c": "category (2-3 words)", "p": importance (1-10) }`;

    const response = await callAIJSON(prompt, 150); // Reduced from 200
    
    let category = response.c || 'Other';
    let importance = parseInt(response.p) || 5;
    
    category = normalizeCategory(category);
    
    await saveAnalysisToStorage(bookmark, { category, importance });
    
    await sleep(300);
  } catch (error) {
    console.error('Fallback processing failed:', error);
    // Save with defaults
    await saveAnalysisToStorage(bookmark, { 
      category: 'Other', 
      importance: 5
    });
  }
}

// ===== MAIN CATEGORIZATION FUNCTION =====

async function categorizeAllBookmarks() {
  try {
    const tree = await chrome.bookmarks.getTree();
    const bookmarks = extractBookmarks(tree[0]);
    const storage = await chrome.storage.local.get(null);

    // Filter unprocessed
    const unprocessed = bookmarks.filter(b => !storage[`category_${b.id}`]);
    
    console.log(`Total: ${bookmarks.length}, Unprocessed: ${unprocessed.length}`);
    
    if (unprocessed.length === 0) {
      console.log('All bookmarks already processed!');
      await organizeFolders();
      await cleanupEmptyFolders();
      return { success: true, processed: 0, message: 'All bookmarks already analyzed' };
    }

    const aiQueue = [];
    let processed = 0;

    // Phase 1: Heuristic classification
    console.log('Phase 1: Heuristic classification...');
    for (const b of unprocessed) {
      const { category, importance, confidence } = heuristicCategorize(b, storage);
      const finalCat = normalizeCategory(category);

      if (confidence >= 0.8) {
        await saveAnalysisToStorage(b, { category: finalCat, importance });
        processed++;
      } else {
        aiQueue.push(b);
      }
    }

    console.log(`✅ Heuristic: ${processed}, AI needed: ${aiQueue.length}`);

    // Phase 2: AI classification for ambiguous ones
    if (aiQueue.length > 0) {
      console.log('Phase 2: AI classification...');
      await classifyWithAIInBatches(aiQueue);
      processed += aiQueue.length;
    }

    // Phase 3: Organization
    console.log('Phase 3: Organizing folders...');
    await organizeFolders();
    
    console.log('Phase 4: Cleanup...');
    await cleanupEmptyFolders();

    return { success: true, processed };
  } catch (error) {
    console.error('Error categorizing:', error);
    return { success: false, error: error.message };
  }
}

// ===== BOOKMARK EXTRACTION =====

function extractBookmarks(node, bookmarks = []) {
  if (node.url) bookmarks.push(node);
  if (node.children) {
    node.children.forEach(child => extractBookmarks(child, bookmarks));
  }
  return bookmarks;
}

// ===== FOLDER ORGANIZATION =====

async function organizeFolders() {
  const tree = await chrome.bookmarks.getTree();
  const bookmarks = extractBookmarks(tree[0]);
  const storage = await chrome.storage.local.get(null);
  const categories = {};
  
  // Group by category
  for (const bookmark of bookmarks) {
    const category = storage[`category_${bookmark.id}`] || 'Other';
    if (!categories[category]) categories[category] = [];
    categories[category].push(bookmark);
  }
  
  // Get bookmark bar
  const bookmarkBar = tree[0].children.find(n => n.title === 'Bookmarks bar' || n.id === '1');
  if (!bookmarkBar) {
    console.error('Bookmark bar not found');
    return;
  }
  
  // Create folders and move bookmarks
  for (const [category, items] of Object.entries(categories)) {
    if (items.length === 0) continue;
    
    let folder = bookmarkBar.children?.find(child => child.title === category && !child.url);
    
    if (!folder) {
      folder = await chrome.bookmarks.create({
        parentId: bookmarkBar.id,
        title: category
      });
      console.log(`✅ Created folder: ${category}`);
    }
    
    for (const item of items) {
      try {
        if (item.parentId !== folder.id) {
          await chrome.bookmarks.move(item.id, { parentId: folder.id });
        }
      } catch (error) {
        console.error(`Error moving "${item.title}":`, error);
      }
    }
  }
}

// ===== CLEANUP =====

async function cleanupEmptyFolders() {
  const tree = await chrome.bookmarks.getTree();
  const bookmarkBar = tree[0].children.find(n => n.title === 'Bookmarks bar' || n.id === '1');
  
  if (!bookmarkBar || !bookmarkBar.children) return;
  
  for (const child of bookmarkBar.children) {
    if (!child.url && child.children) {
      const hasBookmarks = child.children.some(subchild => subchild.url);
      
      if (!hasBookmarks && child.children.length === 0) {
        try {
          await chrome.bookmarks.remove(child.id);
          console.log(`🗑️ Removed empty folder: ${child.title}`);
        } catch (error) {
          console.error(`Error removing folder "${child.title}":`, error);
        }
      }
    }
  }
}

// ===== GET BOOKMARKS WITH DATA =====

async function getBookmarksWithAIData() {
  const tree = await chrome.bookmarks.getTree();
  const bookmarks = extractBookmarks(tree[0]);
  const storage = await chrome.storage.local.get(null);
  
  return bookmarks.map(bookmark => ({
    ...bookmark,
    category: storage[`category_${bookmark.id}`] || 'Uncategorized',
    importance: storage[`importance_${bookmark.id}`] || 0
  }));
}

// ===== MESSAGE HANDLER =====

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'categorizeBookmarks') {
    categorizeAllBookmarks().then(sendResponse);
    return true;
  } else if (request.action === 'getBookmarksWithData') {
    getBookmarksWithAIData().then(sendResponse);
    return true;
  } else if (request.action === 'openDashboard') {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/dashboard.html') });
    sendResponse({ success: true });
    return true;
  }
});