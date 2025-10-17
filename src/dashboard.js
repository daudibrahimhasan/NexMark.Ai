let allBookmarks = [];
let filteredBookmarks = [];
let isDarkMode = localStorage.getItem('darkMode') === 'true';

document.addEventListener('DOMContentLoaded', async () => {
  initDarkMode();
  await loadBookmarks();
  setupEventListeners();
  setupScrollBehavior();
});

function initDarkMode() {
  if (isDarkMode) {
    document.body.classList.add('dark-mode');
    document.getElementById('darkModeToggle').textContent = '☀️';
  }
}

function setupEventListeners() {
  document.getElementById('searchInput').addEventListener('input', applyFilters);
  document.getElementById('categoryFilter').addEventListener('change', applyFilters);
  document.getElementById('priorityFilter').addEventListener('change', applyFilters);
  document.getElementById('sourceFilter').addEventListener('change', applyFilters);
  document.getElementById('sortSelect').addEventListener('change', sortAndDisplay);
  document.getElementById('darkModeToggle').addEventListener('click', toggleDarkMode);
}

function setupScrollBehavior() {
  let lastScroll = 0;
  const navbar = document.getElementById('navbar');
  
  window.addEventListener('scroll', () => {
    const currentScroll = window.pageYOffset;
    
    if (currentScroll > 150) {
      navbar.classList.add('hidden');
    } else {
      navbar.classList.remove('hidden');
    }
    
    lastScroll = currentScroll;
  });
}

async function loadBookmarks() {
  try {
    const response = await chrome.runtime.sendMessage({ action: 'getBookmarksWithData' });
    
    if (!response || !Array.isArray(response)) {
      throw new Error('Invalid response from background script');
    }
    
    allBookmarks = response.map(b => ({
      ...b,
      site: detectSite(b.url),
      domain: extractDomain(b.url),
      favicon: getFaviconUrl(b.url),
      dominantColor: getDominantColor(b.url),
      dateAdded: b.dateAdded || Date.now()
    }));
    
    filteredBookmarks = [...allBookmarks];
    
    populateFilters();
    updateStats();
    await generateAboutYou();
    sortAndDisplay();
    
    document.getElementById('loading').style.display = 'none';
  } catch (error) {
    console.error('Error loading bookmarks:', error);
    document.getElementById('loading').innerHTML = `<p>Error loading bookmarks: ${error.message}</p>`;
  }
}

function detectSite(url) {
  const sites = {
    'youtube.com': 'youtube',
    'youtu.be': 'youtube',
    'github.com': 'github',
    'leetcode.com': 'leetcode',
    'stackoverflow.com': 'stackoverflow',
    'medium.com': 'medium',
    'dev.to': 'dev',
    'twitter.com': 'twitter',
    'x.com': 'twitter',
    'linkedin.com': 'linkedin',
    'facebook.com': 'facebook',
    'reddit.com': 'reddit'
  };
  
  for (const [domain, site] of Object.entries(sites)) {
    if (url.includes(domain)) return site;
  }
  return 'general';
}

function extractDomain(url) {
  try {
    return new URL(url).hostname.replace('www.', '');
  } catch {
    return 'unknown';
  }
}

function getFaviconUrl(url) {
  try {
    const domain = new URL(url).origin;
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
  } catch {
    return '';
  }
}

function getDominantColor(url) {
  const colors = {
    'youtube': '#FF0000',
    'github': '#24292F',
    'leetcode': '#FFA116',
    'stackoverflow': '#F48024',
    'medium': '#00AB6C',
    'twitter': '#1DA1F2',
    'linkedin': '#0A66C2',
    'facebook': '#1877F2',
    'reddit': '#FF4500',
    'dev': '#0A0A0A'
  };
  
  const site = detectSite(url);
  return colors[site] || '#FFFFFF';
}

function populateFilters() {
  const categories = [...new Set(allBookmarks.map(b => b.category))].sort();
  const categoryFilter = document.getElementById('categoryFilter');
  
  categories.forEach(cat => {
    const option = document.createElement('option');
    option.value = cat;
    option.textContent = cat;
    categoryFilter.appendChild(option);
  });
  
  const sources = [...new Set(allBookmarks.map(b => b.site))].sort();
  const sourceFilter = document.getElementById('sourceFilter');
  
  sources.forEach(source => {
    const option = document.createElement('option');
    option.value = source;
    option.textContent = source.charAt(0).toUpperCase() + source.slice(1);
    sourceFilter.appendChild(option);
  });
}

function updateStats() {
  document.getElementById('totalCount').textContent = allBookmarks.length;
  
  const categories = new Set(allBookmarks.map(b => b.category));
  document.getElementById('categoryCount').textContent = categories.size;
  
  const sources = allBookmarks.map(b => b.site);
  const topSource = sources.sort((a,b) =>
    sources.filter(v => v === a).length - sources.filter(v => v === b).length
  ).pop();
  document.getElementById('topSource').textContent = topSource ? topSource.charAt(0).toUpperCase() + topSource.slice(1) : '-';
}

async function generateAboutYou() {
  const categories = allBookmarks.map(b => b.category);
  const topCategories = [...new Set(categories)]
    .map(cat => ({cat, count: categories.filter(c => c === cat).length}))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map(item => item.cat);
  
  const titles = allBookmarks.map(b => b.title).join(', ');
  
  // Simple local analysis without API call
  let summary = generateLocalSummary(topCategories);
  document.getElementById('aboutYouText').textContent = summary;
}

function generateLocalSummary(topCategories) {
  if (topCategories.length === 0) return "Start bookmarking to see your interests!";
  
  const interests = topCategories.slice(0, 2).join(' and ');
  const summaries = [
    `You're deeply interested in ${interests} and continuous learning.`,
    `A tech enthusiast focused on ${interests} and skill development.`,
    `You love exploring ${interests} and staying updated with latest trends.`,
    `Passionate about ${interests} and building technical expertise.`
  ];
  
  return summaries[Math.floor(Math.random() * summaries.length)];
}

function applyFilters() {
  const search = document.getElementById('searchInput').value.toLowerCase();
  const category = document.getElementById('categoryFilter').value;
  const priority = document.getElementById('priorityFilter').value;
  const source = document.getElementById('sourceFilter').value;
  
  filteredBookmarks = allBookmarks.filter(b => {
    const matchSearch = b.title.toLowerCase().includes(search) || 
                       b.url.toLowerCase().includes(search) ||
                       b.summary.toLowerCase().includes(search);
    const matchCategory = category === 'all' || b.category === category;
    const matchPriority = priority === 'all' || 
                         (priority === 'high' && b.importance >= 8) ||
                         (priority === 'medium' && b.importance >= 5 && b.importance < 8) ||
                         (priority === 'low' && b.importance < 5);
    const matchSource = source === 'all' || b.site === source;
    
    return matchSearch && matchCategory && matchPriority && matchSource;
  });
  
  sortAndDisplay();
}

function sortAndDisplay() {
  const sort = document.getElementById('sortSelect').value;
  
  if (sort === 'importance') {
    filteredBookmarks.sort((a, b) => b.importance - a.importance);
  } else if (sort === 'title') {
    filteredBookmarks.sort((a, b) => a.title.localeCompare(b.title));
  } else if (sort === 'category') {
    filteredBookmarks.sort((a, b) => a.category.localeCompare(b.category));
  } else if (sort === 'date') {
    filteredBookmarks.sort((a, b) => b.dateAdded - a.dateAdded);
  }
  
  displayBookmarks();
}

function displayBookmarks() {
  const container = document.getElementById('bookmarkStack');
  container.innerHTML = '';
  
  if (filteredBookmarks.length === 0) {
    container.innerHTML = '<div class="loading-state"><p>No bookmarks found</p></div>';
    return;
  }
  
  filteredBookmarks.forEach(bookmark => {
    const card = createBookmarkCard(bookmark);
    container.appendChild(card);
  });
}

function createBookmarkCard(bookmark) {
  const card = document.createElement('div');
  card.className = 'bookmark-card';
  card.setAttribute('data-site', bookmark.site);
  
  card.innerHTML = `
    <div class="card-favicon">
      <img src="${bookmark.favicon}" alt="${bookmark.site}" onerror="this.style.display='none'">
    </div>
    
    <div class="card-main">
      <div class="card-title">${escapeHtml(bookmark.title)}</div>
      <div class="card-description">${escapeHtml(bookmark.summary)}</div>
    </div>
    
    <div class="card-meta">
      <div class="domain-badge">${escapeHtml(bookmark.domain)}</div>
      <div class="priority-indicator">${bookmark.importance}</div>
    </div>
    
    <div class="quick-actions">
      <button class="action-btn" data-action="open">Open</button>
      <button class="action-btn" data-action="copy">Copy</button>
    </div>
  `;
  
  card.addEventListener('click', (e) => {
    if (e.target.classList.contains('action-btn')) {
      const action = e.target.getAttribute('data-action');
      if (action === 'open') {
        window.open(bookmark.url, '_blank');
      } else if (action === 'copy') {
        navigator.clipboard.writeText(bookmark.url);
        e.target.textContent = '✓ Copied';
        setTimeout(() => e.target.textContent = 'Copy', 1500);
      }
      e.stopPropagation();
    } else if (!e.target.closest('.quick-actions')) {
      window.open(bookmark.url, '_blank');
    }
  });
  
  return card;
}

function toggleDarkMode() {
  isDarkMode = !isDarkMode;
  document.body.classList.toggle('dark-mode');
  document.getElementById('darkModeToggle').textContent = isDarkMode ? '☀️' : '🌙';
  localStorage.setItem('darkMode', isDarkMode);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
