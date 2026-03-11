const STORAGE_KEY = 'cookie-ratings';

export function loadRatings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveRatings(ratings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(ratings));
}

export function addRating(rating) {
  const ratings = loadRatings();
  rating.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  rating.createdAt = new Date().toISOString();
  ratings.unshift(rating);
  saveRatings(ratings);
  return ratings;
}

export function deleteRating(id) {
  const ratings = loadRatings().filter(r => r.id !== id);
  saveRatings(ratings);
  return ratings;
}
