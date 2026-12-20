import express from 'express';

const app = express();
const port = Number(process.env.PORT) || 4000;

app.get('/', (_req, res) => {
  res.send('Commodity Marketplace API is running');
});

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
