const customerForm = document.getElementById('customer-form');
const lookupForm = document.getElementById('lookup-form');
const formMessage = document.getElementById('form-message');
const lookupResult = document.getElementById('lookup-result');
const board = document.getElementById('board');

let stages = [];

async function fetchStages() {
  const response = await fetch('/api/order-stages');
  const data = await response.json();
  stages = data.stages;
}

function renderLookupCustomer(customer) {
  lookupResult.innerHTML = `
    <div class="customer-card">
      <p><strong>Name:</strong> ${customer.customer_name}</p>
      <p><strong>Phone:</strong> ${customer.phone}</p>
      <p><strong>Email:</strong> ${customer.email}</p>
      <p><strong>Organization:</strong> ${customer.organization}</p>
      <p><strong>Status:</strong> ${customer.order_status}</p>
    </div>
  `;
}

function renderBoard(customers) {
  board.innerHTML = '';

  stages.forEach((stage) => {
    const column = document.createElement('div');
    column.className = 'column';
    column.innerHTML = `<h3>${stage}</h3>`;

    const customersInStage = customers.filter((customer) => customer.order_status === stage);

    customersInStage.forEach((customer) => {
      const card = document.createElement('div');
      card.className = 'customer-card';
      card.innerHTML = `
        <p><strong>${customer.customer_name}</strong></p>
        <p>${customer.phone}</p>
        <p>${customer.organization}</p>
      `;

      const statusSelect = document.createElement('select');
      stages.forEach((s) => {
        const option = document.createElement('option');
        option.value = s;
        option.textContent = s;
        option.selected = s === customer.order_status;
        statusSelect.appendChild(option);
      });

      statusSelect.addEventListener('change', async (event) => {
        const nextStatus = event.target.value;
        const response = await fetch(`/api/customers/${customer.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order_status: nextStatus })
        });

        if (!response.ok) {
          alert('Could not update status.');
          return;
        }

        await loadBoard();
      });

      card.appendChild(statusSelect);
      column.appendChild(card);
    });

    board.appendChild(column);
  });
}

async function loadBoard() {
  const response = await fetch('/api/customers');
  const data = await response.json();
  renderBoard(data.customers);
}

customerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  formMessage.textContent = '';

  const formData = new FormData(customerForm);
  const payload = Object.fromEntries(formData.entries());

  const response = await fetch('/api/customers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await response.json();

  if (!response.ok) {
    formMessage.textContent = data.error || 'Something went wrong.';
    formMessage.style.color = 'crimson';
    return;
  }

  customerForm.reset();
  formMessage.textContent = 'Customer saved successfully.';
  formMessage.style.color = 'green';
  await loadBoard();
});

lookupForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  lookupResult.textContent = '';

  const formData = new FormData(lookupForm);
  const phone = formData.get('phone');

  const response = await fetch(`/api/customers/by-phone/${encodeURIComponent(phone)}`);
  const data = await response.json();

  if (!response.ok) {
    lookupResult.textContent = data.error || 'No matching customer found.';
    return;
  }

  renderLookupCustomer(data.customer);
});

async function init() {
  await fetchStages();
  await loadBoard();
}

init();
