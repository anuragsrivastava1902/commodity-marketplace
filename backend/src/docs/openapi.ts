import { OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { env } from '../config/env';
import './modules';
import './shared';
import { registry } from './registry';

// Works from both src/ (development) and dist/ (built): package.json is two folders up.
const pkg = JSON.parse(readFileSync(path.resolve(__dirname, '../../package.json'), 'utf8')) as {
  version: string;
};

// One tag per module. Add a line here when a new module gets documentation.
const tags = [
  { name: 'Health', description: 'Check that the API is alive' },
  { name: 'Auth', description: 'Create an account, log in and see who you are' },
  { name: 'Users', description: 'Users and profiles (the list is for admins)' },
  { name: 'Locations', description: 'The places: state, district, block and village' },
  { name: 'Organisations', description: 'My business (name, type, place, phone)' },
  { name: 'Commodities', description: 'Units, commodities and their quality details' },
  { name: 'Listings', description: 'Post stock, the marketplace and my listings' },
  { name: 'Sellers', description: 'The public page of one seller' },
  { name: 'Requirements', description: 'What buyers want to buy (not an order)' },
  {
    name: 'Enquiries',
    description: 'I am interested, this much, please reply (not an order, no price)',
  },
  {
    name: 'Push alerts',
    description: 'Browser alerts on a phone or computer (a help, not a promise)',
  },
  { name: 'Contact taps', description: 'Taps on phone numbers (the list is for admins)' },
  { name: 'Feedback', description: 'Beta feedback from logged-in people (the list is for admins)' },
];

export function buildOpenApiDocument() {
  return new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: '3.0.3',
    info: {
      title: 'Commodity Marketplace API',
      version: pkg.version,
      description:
        'API of the Village Commodity Marketplace. All answers use the same shape: ' +
        '`{ success: true, data }` or `{ success: false, error: { code, message, details } }`.',
    },
    servers: [{ url: `http://localhost:${env.PORT}`, description: 'This computer' }],
    tags,
  });
}
