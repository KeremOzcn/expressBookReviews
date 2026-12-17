# Express Book Reviews

A bookstore API built with Node.js, Express, Axios, and session-backed JWT authentication. It uses the ten entries and ISBN keys from the [official IBM starter catalog](final_project/router/booksdb.js). Clients can search the catalog, read reviews, and manage their own reviews after signing in.

## Run locally

Use Node.js 22 or newer.

```sh
cd final_project
npm ci
npm test
npm start
```

The API listens on `127.0.0.1:5000` by default. Set `PORT` if you need a different port. Accounts, sessions, and reviews are held in memory and reset when the server restarts.

| Method | Route | Action |
| --- | --- | --- |
| GET | `/` | List all books |
| GET | `/isbn/:isbn` | Read a book by its starter catalog key |
| GET | `/author/:author` | List books by author, ignoring case |
| GET | `/title/:title` | List books by title, ignoring case |
| GET | `/review/:isbn` | Read a book’s reviews |
| POST | `/register` | Create an account with JSON `username` and `password` |
| POST | `/customer/login` | Sign in with the same fields and receive a session cookie |
| PUT | `/customer/auth/review/:isbn` | Add or replace your review with a JSON `review` field or query parameter |
| DELETE | `/customer/auth/review/:isbn` | Delete your review |

The [Axios client](final_project/router/general.js) exports asynchronous methods for listing all books and searching by ISBN, author, or title. The [evidence folder](evidence) contains cURL transcripts from a local run. Authenticated examples use a disposable account and refer to a local password variable and cookie jar.

## Attribution

This project adapts the [IBM Developer Skills Network expressBookReviews starter](https://github.com/ibm-developer-skills-network/expressBookReviews) under its [Apache-2.0 license](LICENSE). The implementation and tests were developed with AI assistance.
