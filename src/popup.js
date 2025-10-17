let isProcessing = false;

document.addEventListener('DOMContentLoaded', async () => {
  await loadPopupData();
  setupEventListeners();
});

function setupEventListeners() {
  document.getElementById('categorizeBtn').addEventListener('click', handleCategorize);
  document.getElementById('dashboardBtn').addEventListener('click', openDashboard);
  
  // Recent item click
  document.getElementById('recentItem').addEventListener('click', openRecentBookmark);
}

async function loadPopupData() {
  try {
    const response = await chrome.runtime.sendMessage({ action: 'getBookmarksWithData' });
    
    if (!response || !Array.isArray(response)) {
      throw new Error('Invalid response');
    }
    
    // Calculate stats
    const total = response.length;
    const analyzed = response.filter(b => 
      b.category && 
      b.category !== 'Uncategorized' && 
      b.importance > 0
    ).length;
    
    // This week count
    const oneWeekAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
    const thisWeekCount = response.filter(b => b.dateAdded >= oneWeekAgo).length;
    
    // Peak day
    const peakDay = getMostActiveDay(response);
    
    // Most recent bookmark
    const recent = response.sort((a, b) => b.dateAdded - a.dateAdded)[0];
    
    // Animate values
    animateValue('totalCount', 0, total, 800);
    setTimeout(() => {
      animateValue('analyzedCount', 0, analyzed, 800);
    }, 200);
    
    // Update quick stats
    setTimeout(() => {
      document.getElementById('peakDay').textContent = `Peak: ${peakDay}`;
      document.getElementById('thisWeek').textContent = `This Week: +${thisWeekCount}`;
    }, 400);
    
    // Update recent item
    if (recent) {
      displayRecentItem(recent);
    }
    
  } catch (error) {
    console.error('Error loading popup data:', error);
    showToast('Unable to load bookmarks', 'error');
  }
}

function displayRecentItem(bookmark) {
  const faviconContainer = document.getElementById('recentFavicon');
  const title = document.getElementById('recentTitle');
  const domain = document.getElementById('recentDomain');
  
  // Get favicon
  const faviconUrl = getFaviconUrl(bookmark.url);
  faviconContainer.innerHTML = `<img src="${faviconUrl}" alt="favicon" onerror="this.parentElement.innerHTML='📚'">`;
  
  // Set title and domain
  title.textContent = bookmark.title || 'Untitled';
  domain.textContent = extractDomain(bookmark.url);
  
  // Store URL for click handler
  faviconContainer.dataset.url = bookmark.url;
  title.dataset.url = bookmark.url;
}

function openRecentBookmark(e) {
  const url = e.currentTarget.querySelector('[data-url]')?.dataset.url;
  if (url) {
    chrome.tabs.create({ url });
  }
}

function getMostActiveDay(bookmarks) {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayCounts = {};
  
  bookmarks.forEach(b => {
    const day = new Date(b.dateAdded).getDay();
    const dayName = dayNames[day];
    dayCounts[dayName] = (dayCounts[dayName] || 0) + 1;
  });
  
  const entries = Object.entries(dayCounts);
  if (entries.length === 0) return '—';
  
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][0];
}

function getFaviconUrl(url) {
  try {
    const domain = new URL(url).origin;
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
  } catch {
    return '';
  }
}

function extractDomain(url) {
  try {
    return new URL(url).hostname.replace('www.', '');
  } catch {
    return 'unknown';
  }
}

function animateValue(id, start, end, duration) {
  const element = document.getElementById(id);
  const range = end - start;
  const increment = range / (duration / 16);
  let current = start;
  
  const timer = setInterval(() => {
    current += increment;
    if (current >= end) {
      element.textContent = Math.round(end);
      clearInterval(timer);
    } else {
      element.textContent = Math.round(current);
    }
  }, 16);
}

async function handleCategorize() {
  if (isProcessing) return;
  
  isProcessing = true;
  const btn = document.getElementById('categorizeBtn');
  btn.disabled = true;
  
  showElement('progressOverlay');
  
  try {
    const response = await chrome.runtime.sendMessage({ action: 'categorizeBookmarks' });
    
    if (response.success) {
      showToast('✓ Bookmarks categorized!', 'success');
      
      const progressFill = document.getElementById('progressFill');
      progressFill.style.width = '100%';
      
      setTimeout(() => {
        hideElement('progressOverlay');
        progressFill.style.width = '0%';
        loadPopupData();
      }, 1500);
    } else {
      throw new Error(response.error || 'Failed');
    }
  } catch (error) {
    console.error('Error:', error);
    showToast('✗ Categorization failed', 'error');
    hideElement('progressOverlay');
  } finally {
    isProcessing = false;
    btn.disabled = false;
  }
}

chrome.runtime.onMessage.addListener((request) => {
  if (request.action === 'progress') {
    const progressFill = document.getElementById('progressFill');
    const progressText = document.getElementById('progressText');
    const percent = Math.round((request.processed / request.total) * 100);
    
    progressFill.style.width = `${percent}%`;
    progressText.textContent = `Processing ${request.processed}/${request.total}...`;
  }
});

function openDashboard() {
  chrome.runtime.sendMessage({ action: 'openDashboard' });
  window.close();
}

function showToast(message, type = '') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast ${type}`;
  toast.classList.remove('hidden');
  
  setTimeout(() => {
    toast.classList.add('hidden');
  }, 3000);
}

function showElement(id) {
  document.getElementById(id).classList.remove('hidden');
}

function hideElement(id) {
  document.getElementById(id).classList.add('hidden');
}
