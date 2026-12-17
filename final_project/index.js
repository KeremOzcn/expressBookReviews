// Adapted from the IBM Developer Skills Network expressBookReviews starter.
const { randomBytes } = require('node:crypto');
const express = require('express');
const session = require('express-session');
const initialBooks = require('./router/booksdb');
const { createAccounts, createCustomerRouter } = require('./router/auth_users');
const { createPublicRouter } = require('./router/general');

function createApp() {
  const app = express();
  const books = Object.fromEntries(Object.entries(initialBooks).map(([isbn, book]) => [
    isbn,
    { ...book, reviews: Object.assign(Object.create(null), book.reviews) },
  ]));
  const accounts = createAccounts();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use('/customer', session({
    name: 'bookshop.sid',
    secret: randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 60 * 60 * 1000 },
  }));
  app.use('/customer', createCustomerRouter(books, accounts, randomBytes(32)));
  app.use('/', createPublicRouter(books, accounts));

  app.use((_req, res) => res.status(404).json({ message: 'Route not found' }));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ message: 'Request body must contain valid JSON' });
    }
    if (error.status === 413) {
      return res.status(413).json({ message: 'Request body is too large' });
    }
    if (error.status === 400) {
      return res.status(400).json({ message: 'Invalid request' });
    }
    console.error(error.message);
    return res.status(500).json({ message: 'Unexpected server error' });
  });
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 5000);
  const host = process.env.HOST ?? '127.0.0.1';
  const server = createApp().listen(port, host, () => {
    console.log(`Book review API listening on http://${host}:${server.address().port}`);
  });
}

module.exports = { createApp };
