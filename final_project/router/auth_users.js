// Adapted from the IBM Developer Skills Network expressBookReviews starter.
const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const express = require('express');
const jwt = require('jsonwebtoken');

const hashPassword = promisify(scrypt);
const sessionLifetime = '1h';

function readCredentials(body) {
  const { username, password } = body ?? {};
  if (typeof username !== 'string' || !/^[a-zA-Z0-9._-]{3,32}$/.test(username)) return null;
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) return null;
  return { username, password };
}

function createAccounts() {
  const records = new Map();

  return {
    async register({ username, password }) {
      if (records.has(username)) return false;
      const salt = randomBytes(16);
      const digest = await hashPassword(password, salt, 64);
      // Another request may have registered the same username during hashing.
      if (records.has(username)) return false;
      records.set(username, { salt, digest });
      return true;
    },
    async verify({ username, password }) {
      const account = records.get(username);
      if (!account) return false;
      const digest = await hashPassword(password, account.salt, 64);
      return timingSafeEqual(digest, account.digest);
    },
  };
}

function createCustomerRouter(books, accounts, jwtSecret) {
  const router = express.Router();

  router.post('/login', async (req, res, next) => {
    const credentials = readCredentials(req.body);
    if (!credentials || !await accounts.verify(credentials)) {
      return res.status(401).json({ message: 'Invalid username or password' });
    }

    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.token = jwt.sign({}, jwtSecret, {
        subject: credentials.username,
        algorithm: 'HS256',
        expiresIn: sessionLifetime,
      });
      return req.session.save((saveError) => {
        if (saveError) return next(saveError);
        return res.json({ message: 'Login successful', username: credentials.username });
      });
    });
  });

  router.use('/auth', (req, res, next) => {
    try {
      const claims = jwt.verify(req.session.token, jwtSecret, { algorithms: ['HS256'] });
      req.reviewAuthor = claims.sub;
      return next();
    } catch {
      return res.status(401).json({ message: 'Log in to manage reviews' });
    }
  });

  router.param('isbn', (req, res, next, isbn) => {
    if (!Object.hasOwn(books, isbn)) return res.status(404).json({ message: 'Book not found' });
    req.reviewBook = books[isbn];
    return next();
  });

  router.put('/auth/review/:isbn', (req, res) => {
    const review = req.body?.review ?? req.query.review;
    if (typeof review !== 'string' || !review.trim() || review.length > 1000) {
      return res.status(400).json({ message: 'Review must contain 1 to 1000 characters' });
    }
    const { reviews } = req.reviewBook;
    const existed = Object.hasOwn(reviews, req.reviewAuthor);
    reviews[req.reviewAuthor] = review.trim();
    return res.json({ message: existed ? 'Review updated' : 'Review added', reviews });
  });

  router.delete('/auth/review/:isbn', (req, res) => {
    const { reviews } = req.reviewBook;
    if (!Object.hasOwn(reviews, req.reviewAuthor)) {
      return res.status(404).json({ message: 'You have no review for this book' });
    }
    delete reviews[req.reviewAuthor];
    return res.json({ message: 'Review deleted', reviews });
  });

  return router;
}

module.exports = { createAccounts, createCustomerRouter, readCredentials };
