// Adapted from the IBM Developer Skills Network expressBookReviews starter.
const axios = require('axios');
const express = require('express');
const { readCredentials } = require('./auth_users');

function createPublicRouter(books, accounts) {
  const router = express.Router();

  router.post('/register', async (req, res) => {
    const credentials = readCredentials(req.body);
    if (!credentials) {
      return res.status(400).json({
        message: 'Use a 3–32 character username (letters, digits, dot, underscore or hyphen) and an 8–128 character password',
      });
    }
    if (!await accounts.register(credentials)) {
      return res.status(409).json({ message: 'Username already registered' });
    }
    return res.status(201).json({ message: 'User registered successfully', username: credentials.username });
  });

  router.get('/', (_req, res) => res.json(books));

  router.param('isbn', (req, res, next, isbn) => {
    if (!Object.hasOwn(books, isbn)) return res.status(404).json({ message: 'Book not found' });
    req.catalogBook = books[isbn];
    return next();
  });

  router.get('/isbn/:isbn', (req, res) => res.json(req.catalogBook));
  router.get('/review/:isbn', (req, res) => res.json(req.catalogBook.reviews));

  function searchBy(field) {
    return (req, res) => {
      const value = req.params[field].trim().toLowerCase();
      const matches = Object.fromEntries(
        Object.entries(books).filter(([, book]) => book[field].toLowerCase() === value),
      );
      if (!Object.keys(matches).length) {
        return res.status(404).json({ message: `No books found for that ${field}` });
      }
      return res.json(matches);
    };
  }

  router.get('/author/:author', searchBy('author'));
  router.get('/title/:title', searchBy('title'));
  return router;
}

function createBookClient(baseURL = 'http://127.0.0.1:5000') {
  async function getBookData(path) {
    try {
      const { data } = await axios.get(path, { baseURL, timeout: 5000 });
      return data;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        throw new Error(error.response.data.message ?? 'Book not found', { cause: error });
      }
      throw new Error('The book review API could not return the requested books', { cause: error });
    }
  }

  return {
    getAllBooks: () => getBookData('/'),
    getBooksByISBN: (isbn) => getBookData(`/isbn/${encodeURIComponent(isbn)}`),
    getBooksByAuthor: (author) => getBookData(`/author/${encodeURIComponent(author)}`),
    getBooksByTitle: (title) => getBookData(`/title/${encodeURIComponent(title)}`),
  };
}

module.exports = { createBookClient, createPublicRouter };
