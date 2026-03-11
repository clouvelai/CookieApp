import { BAKERIES } from './bakeries.js';
import { loadRatings, addRating, deleteRating } from './store.js';

// ── DOM refs ────────────────────────────────────────
const tabs = document.querySelectorAll('.tab');
const views = document.querySelectorAll('.view');
const mapEl = document.getElementById('map');
const form = document.getElementById('rating-form');
const starBtns = document.querySelectorAll('#star-rating button');
const ratingInput = document.getElementById('rating-value');
const photoBtn = document.getElementById('photo-btn');
const photoInput = document.getElementById('photo-input');
const photoPreview = document.getElementById('photo-preview');
const locationSelect = document.getElementById('location-select');
const customLocation = document.getElementById('custom-location');
const historyList = document.getElementById('history-list');
const historyEmpty = document.getElementById('history-empty');

let map;
let ratingsLayer;
let currentPhoto = null;

// ── Tabs ────────────────────────────────────────────
tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    views.forEach(v => v.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`view-${tab.dataset.tab}`).classList.add('active');

    if (tab.dataset.tab === 'map' && map) {
      setTimeout(() => map.invalidateSize(), 100);
    }
    if (tab.dataset.tab === 'history') {
      renderHistory();
    }
  });
});

// ── Map ─────────────────────────────────────────────
function initMap() {
  map = L.map(mapEl, {
    zoomControl: false,
  }).setView([42.3601, -71.0589], 13);

  L.control.zoom({ position: 'topright' }).addTo(map);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(map);

  ratingsLayer = L.layerGroup().addTo(map);

  // Add bakery markers
  BAKERIES.forEach(b => {
    const icon = L.divIcon({
      className: 'map-pin-icon',
      html: '🍪',
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });

    const marker = L.marker([b.lat, b.lng], { icon }).addTo(map);
    marker.bindPopup(`
      <div class="bakery-popup">
        <h3>${b.name}</h3>
        <p>${b.address}</p>
        <button onclick="window.__rateBakery('${b.name}')">Rate a Cookie</button>
      </div>
    `);
  });

  // Overlay rated bakeries
  renderMapRatings();
}

// Expose to popup onclick
window.__rateBakery = (name) => {
  document.getElementById('bakery-name').value = name;
  locationSelect.value = name;
  tabs[1].click();
};

function renderMapRatings() {
  if (!ratingsLayer) return;
  ratingsLayer.clearLayers();

  const ratings = loadRatings();
  // Group by bakery to show average
  const grouped = {};
  ratings.forEach(r => {
    if (r.lat && r.lng) {
      if (!grouped[r.bakeryName]) {
        grouped[r.bakeryName] = { total: 0, count: 0, lat: r.lat, lng: r.lng };
      }
      grouped[r.bakeryName].total += r.rating;
      grouped[r.bakeryName].count += 1;
    }
  });

  Object.entries(grouped).forEach(([name, data]) => {
    const avg = (data.total / data.count).toFixed(1);
    const icon = L.divIcon({
      className: 'map-pin-icon',
      html: `<span style="font-size:14px;background:var(--amber-500);color:#fff;padding:2px 8px;border-radius:12px;font-weight:700;white-space:nowrap;">${avg} 🍪</span>`,
      iconSize: [60, 24],
      iconAnchor: [30, 12],
    });
    L.marker([data.lat, data.lng], { icon }).addTo(ratingsLayer)
      .bindPopup(`<b>${name}</b><br>Average: ${avg}/5 (${data.count} rating${data.count > 1 ? 's' : ''})`);
  });
}

// ── Star Rating ─────────────────────────────────────
starBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const val = parseInt(btn.dataset.value, 10);
    ratingInput.value = val;
    starBtns.forEach(b => {
      b.classList.toggle('active', parseInt(b.dataset.value, 10) <= val);
    });
  });
});

// ── Photo ───────────────────────────────────────────
photoBtn.addEventListener('click', () => photoInput.click());

photoInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (ev) => {
    // Resize for storage
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const MAX = 800;
      let w = img.width, h = img.height;
      if (w > MAX || h > MAX) {
        if (w > h) { h = Math.round(h * MAX / w); w = MAX; }
        else { w = Math.round(w * MAX / h); h = MAX; }
      }
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      currentPhoto = canvas.toDataURL('image/jpeg', 0.7);
      photoPreview.src = currentPhoto;
      photoPreview.classList.remove('hidden');
      photoBtn.classList.add('hidden');
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

// ── Location Select ─────────────────────────────────
BAKERIES.forEach(b => {
  const opt = document.createElement('option');
  opt.value = b.name;
  opt.textContent = b.name;
  locationSelect.appendChild(opt);
});
const customOpt = document.createElement('option');
customOpt.value = '__custom__';
customOpt.textContent = '+ Add custom location';
locationSelect.appendChild(customOpt);

locationSelect.addEventListener('change', () => {
  customLocation.classList.toggle('hidden', locationSelect.value !== '__custom__');
});

// ── Form Submit ─────────────────────────────────────
form.addEventListener('submit', (e) => {
  e.preventDefault();

  const bakeryName = document.getElementById('bakery-name').value.trim();
  const cookieName = document.getElementById('cookie-name').value.trim();
  const rating = parseInt(ratingInput.value, 10);
  const notes = document.getElementById('notes').value.trim();

  if (!bakeryName || !cookieName) {
    showToast('Please fill in bakery and cookie name');
    return;
  }
  if (!rating) {
    showToast('Please select a cookie rating');
    return;
  }

  // Find coordinates
  let lat = null, lng = null;
  const bakery = BAKERIES.find(b => b.name === locationSelect.value);
  if (bakery) {
    lat = bakery.lat;
    lng = bakery.lng;
  }

  addRating({
    bakeryName,
    cookieName,
    rating,
    notes,
    photo: currentPhoto,
    lat,
    lng,
  });

  // Reset form
  form.reset();
  ratingInput.value = '0';
  starBtns.forEach(b => b.classList.remove('active'));
  currentPhoto = null;
  photoPreview.classList.add('hidden');
  photoPreview.src = '';
  photoBtn.classList.remove('hidden');
  customLocation.classList.add('hidden');

  showToast('Rating saved!');
  renderMapRatings();
});

// ── History ─────────────────────────────────────────
function renderHistory() {
  const ratings = loadRatings();
  historyEmpty.classList.toggle('hidden', ratings.length > 0);
  historyList.innerHTML = '';

  ratings.forEach(r => {
    const card = document.createElement('div');
    card.className = 'rating-card';

    const cookies = '🍪'.repeat(r.rating) + '<span style="opacity:.2">' + '🍪'.repeat(5 - r.rating) + '</span>';
    const date = new Date(r.createdAt).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
    });

    card.innerHTML = `
      ${r.photo ? `<img class="rating-card-photo" src="${r.photo}" alt="${r.cookieName}" />` : ''}
      <div class="rating-card-body">
        <div class="rating-card-header">
          <h3>${escapeHtml(r.cookieName)}</h3>
          <span class="cookies">${cookies}</span>
        </div>
        <div class="rating-card-bakery">${escapeHtml(r.bakeryName)}</div>
        ${r.notes ? `<p class="rating-card-notes">${escapeHtml(r.notes)}</p>` : ''}
        <div class="rating-card-date">${date}</div>
      </div>
      <div class="rating-card-actions">
        <button class="delete-btn" data-id="${r.id}">Delete</button>
      </div>
    `;

    card.querySelector('.delete-btn').addEventListener('click', () => {
      deleteRating(r.id);
      renderHistory();
      renderMapRatings();
      showToast('Rating deleted');
    });

    historyList.appendChild(card);
  });
}

// ── Helpers ─────────────────────────────────────────
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function showToast(message) {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2200);
}

// ── Init ────────────────────────────────────────────
initMap();
renderHistory();
