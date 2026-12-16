const API_URL = 'api.php';

const bookingForm = document.getElementById('bookingForm');
const submitBtn = document.getElementById('submitBtn');
const bookingsTableBody = document.getElementById('bookingsTableBody');
const searchInput = document.getElementById('searchInput');
const statusFilter = document.getElementById('statusFilter');
const alertBanner = document.getElementById('alertBanner');

let searchTimeout = null;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function showAlert(message, type = 'success') {
  alertBanner.textContent = message;
  alertBanner.className = `alert ${type}`;
  clearTimeout(showAlert._timer);
  showAlert._timer = setTimeout(() => {
    alertBanner.className = 'alert hidden';
  }, 4000);
}

function formatMoney(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(num);
}

function renderStatusBadge(status) {
  const normalized = ['Confirmed', 'Pending', 'Cancelled'].includes(status) ? status : 'Pending';
  const cssClass = `badge badge-${normalized.toLowerCase()}`;
  return `<span class="${cssClass}">${escapeHtml(normalized)}</span>`;
}

function updateStats(bookings) {
  document.getElementById('statTotalBookings').textContent = String(bookings.length);

  const totalGuests = bookings.reduce((sum, item) => sum + (Number(item.guests) || 0), 0);
  document.getElementById('statTotalGuests').textContent = String(totalGuests);

  const confirmedCount = bookings.filter((item) => item.status === 'Confirmed').length;
  document.getElementById('statConfirmed').textContent = String(confirmedCount);

  const revenue = bookings
    .filter((item) => item.status !== 'Cancelled')
    .reduce((sum, item) => sum + (Number(item.total_amount) || 0), 0);
  document.getElementById('statRevenue').textContent = formatMoney(revenue);
}

function renderBookings(bookings) {
  updateStats(bookings);

  if (!bookings.length) {
    bookingsTableBody.innerHTML = '<tr><td colspan="8" class="empty-cell">No bookings found.</td></tr>';
    return;
  }

  bookingsTableBody.innerHTML = bookings
    .map(
      (booking) => `
      <tr>
        <td><strong>${escapeHtml(booking.booking_code)}</strong></td>
        <td>
          ${escapeHtml(booking.traveler_name)}
          <span class="traveler-sub">${escapeHtml(booking.email)}</span>
        </td>
        <td>${escapeHtml(booking.destination)}</td>
        <td>${escapeHtml(booking.travel_date)}</td>
        <td>${escapeHtml(booking.guests)}</td>
        <td>${escapeHtml(formatMoney(booking.total_amount))}</td>
        <td>${renderStatusBadge(booking.status)}</td>
        <td>
          <button
            type="button"
            class="btn btn-delete"
            data-id="${escapeHtml(booking.id)}"
            data-code="${escapeHtml(booking.booking_code)}"
          >
            Delete
          </button>
        </td>
      </tr>
    `
    )
    .join('');
}

async function fetchBookings() {
  const params = new URLSearchParams();
  const search = searchInput.value.trim();
  const status = statusFilter.value;

  if (search) params.set('search', search);
  if (status) params.set('status', status);

  const queryString = params.toString() ? `?${params.toString()}` : '';

  try {
    const response = await fetch(`${API_URL}${queryString}`);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Failed to load bookings.');
    }
    renderBookings(data.bookings || []);
  } catch (err) {
    bookingsTableBody.innerHTML = `<tr><td colspan="8" class="empty-cell">${escapeHtml(err.message)}</td></tr>`;
  }
}

bookingForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const payload = {
    traveler_name: document.getElementById('travelerName').value.trim(),
    email: document.getElementById('travelerEmail').value.trim(),
    destination: document.getElementById('destination').value.trim(),
    travel_date: document.getElementById('travelDate').value,
    guests: Number(document.getElementById('guests').value),
    total_amount: Number(document.getElementById('totalAmount').value),
    status: document.getElementById('status').value,
  };

  submitBtn.disabled = true;
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Could not add booking.');
    }

    bookingForm.reset();
    document.getElementById('guests').value = '1';
    document.getElementById('totalAmount').value = '0.00';
    showAlert(`Booking ${data.booking.booking_code} added successfully.`, 'success');
    await fetchBookings();
  } catch (err) {
    showAlert(err.message, 'error');
  } finally {
    submitBtn.disabled = false;
  }
});

bookingsTableBody.addEventListener('click', async (event) => {
  const button = event.target.closest('.btn-delete');
  if (!button) return;

  const id = button.dataset.id;
  const code = button.dataset.code;

  if (!window.confirm(`Delete booking ${code}? This cannot be undone.`)) {
    return;
  }

  button.disabled = true;
  try {
    const response = await fetch(`${API_URL}?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Failed to delete booking.');
    }

    showAlert(`Booking ${code} deleted.`, 'success');
    await fetchBookings();
  } catch (err) {
    showAlert(err.message, 'error');
    button.disabled = false;
  }
});

searchInput.addEventListener('input', () => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(fetchBookings, 200);
});

statusFilter.addEventListener('change', fetchBookings);

document.addEventListener('DOMContentLoaded', fetchBookings);