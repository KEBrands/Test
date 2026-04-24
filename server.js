const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;
const publicDir = path.join(__dirname, 'public');
const dataPath = path.join(__dirname, 'data.json');

const ORDER_STAGES = [
  'to do',
  'printing',
  'embroidery',
  'quality check',
  'ready for pickup',
  'completed'
];

function ensureDataFile() {
  if (!fs.existsSync(dataPath)) {
    fs.writeFileSync(dataPath, JSON.stringify({ customers: [], nextId: 1 }, null, 2));
  }
}

function readData() {
  ensureDataFile();
  return JSON.parse(fs.readFileSync(dataPath, 'utf8'));
}

function writeData(data) {
  fs.writeFileSync(dataPath, JSON.stringify(data, null, 2));
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';

    req.on('data', (chunk) => {
      body += chunk;
    });

    req.on('end', () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error('Invalid JSON body'));
      }
    });

    req.on('error', reject);
  });
}

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.html') return 'text/html; charset=utf-8';
  if (ext === '.css') return 'text/css; charset=utf-8';
  if (ext === '.js') return 'application/javascript; charset=utf-8';
  return 'application/octet-stream';
}

function serveStaticFile(res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.join(publicDir, safePath);

  if (!filePath.startsWith(publicDir) || !fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const content = fs.readFileSync(filePath);
  res.writeHead(200, { 'Content-Type': getContentType(filePath) });
  res.end(content);
}

async function handler(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/api/order-stages') {
    sendJson(res, 200, { stages: ORDER_STAGES });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/customers') {
    const data = readData();
    sendJson(res, 200, { customers: data.customers });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/customers') {
    try {
      const body = await parseBody(req);
      const requiredFields = ['customer_name', 'phone', 'email', 'organization'];
      const missingField = requiredFields.find((field) => !body[field] || !String(body[field]).trim());

      if (missingField) {
        sendJson(res, 400, { error: 'All fields are required.' });
        return;
      }

      const data = readData();
      const normalizedPhone = String(body.phone).trim();
      const existing = data.customers.find((customer) => customer.phone === normalizedPhone);

      if (existing) {
        sendJson(res, 409, { error: 'A customer with this phone number already exists.' });
        return;
      }

      const now = new Date().toISOString();
      const customer = {
        id: data.nextId,
        customer_name: String(body.customer_name).trim(),
        phone: normalizedPhone,
        email: String(body.email).trim(),
        organization: String(body.organization).trim(),
        order_status: ORDER_STAGES[0],
        created_at: now,
        updated_at: now
      };

      data.customers.unshift(customer);
      data.nextId += 1;
      writeData(data);

      sendJson(res, 201, { customer });
    } catch (error) {
      sendJson(res, 400, { error: error.message || 'Could not create customer record.' });
    }

    return;
  }

  if (req.method === 'GET' && pathname.startsWith('/api/customers/by-phone/')) {
    const phone = decodeURIComponent(pathname.replace('/api/customers/by-phone/', '')).trim();
    const data = readData();
    const customer = data.customers.find((item) => item.phone === phone);

    if (!customer) {
      sendJson(res, 404, { error: 'No customer found for that phone number.' });
      return;
    }

    sendJson(res, 200, { customer });
    return;
  }

  if (req.method === 'PATCH' && pathname.match(/^\/api\/customers\/\d+\/status$/)) {
    try {
      const id = Number(pathname.split('/')[3]);
      const body = await parseBody(req);

      if (!ORDER_STAGES.includes(body.order_status)) {
        sendJson(res, 400, { error: 'Invalid order status.' });
        return;
      }

      const data = readData();
      const customer = data.customers.find((item) => item.id === id);

      if (!customer) {
        sendJson(res, 404, { error: 'Customer not found.' });
        return;
      }

      customer.order_status = body.order_status;
      customer.updated_at = new Date().toISOString();
      writeData(data);

      sendJson(res, 200, { customer });
    } catch (error) {
      sendJson(res, 400, { error: error.message || 'Could not update status.' });
    }

    return;
  }

  if (req.method === 'GET') {
    serveStaticFile(res, pathname);
    return;
  }

  sendJson(res, 404, { error: 'Route not found.' });
}

ensureDataFile();

http.createServer(handler).listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
