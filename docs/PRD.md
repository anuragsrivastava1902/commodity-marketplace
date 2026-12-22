# Product Requirements Document (PRD)

# Village Commodity Marketplace

**Version:** 1.0  
**Status:** Initial Product Specification  
**Product Type:** Web-based B2B/B2C Commodity Marketplace  
**Initial Commodity:** Milk  
**Future Scope:** Agricultural and other locally traded commodities

> Note: This PRD was written when an earlier version of the app existed. That code is lost, so the project is being rebuilt from scratch. See IMPLEMENTATION_PLAN.md.

---

# 1. Product Overview

## 1.1 Product Vision

Build a digital marketplace that connects rural producers, local collection centres, traders, wholesalers, processors and buyers.

The platform will allow users to discover available commodities, publish their supply, explore market opportunities, negotiate prices and manage transactions.

The platform will initially focus on the village-level milk trading ecosystem, with an architecture that supports other commodities such as wheat, rice, mustard, garlic, potatoes, vegetables and fruits in the future.

**Core vision:**

Digitise local commodity trading and make it easier for buyers and sellers to discover each other and conduct business.

## 1.2 Problem Statement

In rural areas, commodity trading often depends on local networks and personal relationships.

Examples:

- Farmers sell milk to local collection centres.
- Collection centres aggregate milk from multiple farmers.
- Larger collectors purchase milk from smaller collection centres.
- Dairies and processing companies purchase bulk quantities.
- Agricultural producers depend on local traders and intermediaries to sell their produce.

Potential problems include:

- Limited visibility of available supply.
- Difficulty discovering alternative buyers.
- Limited price transparency.
- Dependence on existing trading networks.
- Manual communication and negotiation.
- Lack of organised transaction records.

The application aims to address these problems through a common digital marketplace.

These problems are business hypotheses that must be validated with actual traders and farmers.

---

# 2. Understanding the Initial Milk Business

The initial business domain is the rural milk supply chain.

## 2.1 Existing Business Workflow

1. A farmer owns cows or buffaloes.
2. The farmer collects milk daily.
3. The farmer takes milk to a local milk collection centre.
4. The collection centre measures milk quantity and quality.
5. Quality parameters such as fat percentage and SNF are measured using a milk analyser.
6. The collection centre calculates the purchase price according to its applicable pricing policy.
7. The collection centre aggregates milk from multiple farmers.
8. The collected milk is sold to a larger collector, dairy or processing company.

## 2.2 Where the Application Fits

The initial marketplace should focus on connecting commodity suppliers with potential buyers.

Example:

- A village collection centre has 300 litres of buffalo milk available.
- It publishes a listing on the application.
- A larger collector discovers the listing.
- The buyer enquires about the quantity and quality.
- Both parties negotiate the price.
- They agree on the transaction.
- The transaction is fulfilled and recorded.

The application initially facilitates market discovery and trading.

It is not intended to replace existing milk collection machines, dairy processing systems or physical collection centres.

---

# 3. Target Users and Roles

The platform should support multiple user types.

## 3.1 Farmer / Producer

- Produces commodities.
- Can publish available produce.
- Can discover potential buyers.
- Can participate in transactions.

## 3.2 Collection Centre

- Purchases commodities from producers.
- Aggregates supply.
- Publishes available stock.
- Sells aggregated quantities to larger buyers.

## 3.3 Trader / Wholesaler

- Purchases commodities from multiple suppliers.
- Can publish available stock.
- Can sell commodities to other businesses.

## 3.4 Buyer / Purchaser

- Searches available commodities.
- Views listing details.
- Sends enquiries.
- Negotiates prices.
- Places orders or confirms trades.

## 3.5 Admin

- Manages platform users.
- Manages organisations.
- Manages commodity categories.
- Monitors listings.
- Manages platform configuration.
- Can monitor transactions and user activity.

**Important:** Buyer and seller should not be mutually exclusive account types. A user or organisation can perform both activities.

---

# 4. Existing Implemented Features

The following features were implemented in the initial application (now lost; to be rebuilt).

| ID  | Feature                        | Status           |
| --- | ------------------------------ | ---------------- |
| F01 | Buyer/Seller registration      | Completed (lost) |
| F02 | Buyer/Seller login             | Completed (lost) |
| F03 | Admin can view all users       | Completed (lost) |
| F04 | Admin can search users by name | Completed (lost) |
| F05 | Sellers can publish stock      | Completed (lost) |
| F06 | Users can view daily stock     | Completed (lost) |

The existing implementation should be inspected before making changes.

Do not unnecessarily rewrite working functionality.

Refactor incrementally where required.

---

# 5. Product Requirements

## 5.1 User and Organisation Management

The platform should support:

- User registration.
- User authentication.
- User profile management.
- Business/organisation creation.
- Organisation membership.
- Multiple users belonging to one organisation.
- Multiple roles for users.
- Business type selection.
- Business location management.

Examples of business types:

- Farmer.
- Collection Centre.
- Trader.
- Wholesaler.
- Dairy.
- Processing Company.

## 5.2 Commodity Management

Admin should be able to manage commodities.

Initial commodities may include:

- Milk.
- Wheat.
- Rice.
- Mustard.
- Garlic.
- Potatoes.
- Vegetables.
- Fruits.

Each commodity should have configurable properties.

Examples:

| Commodity | Attributes                |
| --------- | ------------------------- |
| Milk      | Fat %, SNF %, density     |
| Wheat     | Moisture %, grain quality |
| Mustard   | Moisture %, oil content   |
| Garlic    | Size, grade, variety      |
| Potato    | Size, grade, variety      |

The system must not hardcode milk-specific attributes into the common listing structure.

Commodity-specific attributes should be configurable.

## 5.3 Listing Management

Sellers should be able to:

- Create a listing.
- Select a commodity.
- Enter available quantity.
- Select the unit of measurement.
- Enter expected price.
- Add quality attributes.
- Specify location.
- Specify availability date/time.
- Update listing details.
- Mark a listing as unavailable.
- View their own listings.
- View listing history.

Suggested listing statuses:

- Draft.
- Active.
- Partially Fulfilled.
- Sold.
- Expired.
- Cancelled.

A listing should support partial fulfilment.

Example:

A seller publishes 500 litres of milk.

A buyer purchases 200 litres.

The remaining available quantity should become 300 litres.

## 5.4 Marketplace Discovery

Users should be able to:

- View available listings.
- Search by commodity.
- Filter by location.
- Filter by quantity.
- Filter by price.
- Filter by quality attributes.
- View seller information.
- View listing details.

Location hierarchy should support:

Village → Block → District → State.

## 5.5 Trade and Order Management

The application should eventually support the following workflow:

1. Buyer discovers a listing.
2. Buyer sends an enquiry.
3. Buyer specifies the required quantity.
4. Buyer proposes a price.
5. Seller accepts, rejects or counters the offer.
6. Both parties agree on terms.
7. A trade/order is confirmed.
8. Seller dispatches the commodity.
9. Buyer confirms receipt.
10. Transaction is marked completed.

Suggested order statuses:

- Pending.
- Accepted.
- Rejected.
- Confirmed.
- Dispatched.
- Partially Fulfilled.
- Completed.
- Cancelled.

## 5.6 Transaction and Payment Management

Future requirements:

- Record agreed transaction price.
- Record ordered quantity.
- Record delivered quantity.
- Record payment status.
- Maintain transaction history.
- Support partial payments.
- Support payment references.

Online payment integration is not part of the initial MVP.

The platform should initially allow users to record payments made outside the application.

---

# 6. Technical Requirements

## 6.1 Recommended Technology Stack

| Layer             | Technology                |
| ----------------- | ------------------------- |
| Frontend          | React                     |
| Backend           | Node.js                   |
| Backend Framework | Express.js                |
| Database          | PostgreSQL                |
| ORM               | Prisma                    |
| API Style         | REST                      |
| API Documentation | OpenAPI / Swagger         |
| Authentication    | JWT                       |
| Password Hashing  | bcrypt                    |
| Validation        | Zod                       |
| Styling           | Tailwind CSS              |
| API Testing       | Postman                   |
| Automated Testing | Vitest / Jest + Supertest |
| Version Control   | Git + GitHub              |
| CI/CD             | GitHub Actions            |

## 6.2 Architecture

Use a **Modular Monolith Architecture**.

Do not introduce microservices at this stage.

Keep business modules separate and maintain clear boundaries.

Suggested backend modules:

- Authentication
- Users
- Organisations
- Organisation Members
- Locations
- Commodities
- Commodity Attributes
- Listings
- Offers
- Orders
- Transactions
- Payments
- Notifications
- Administration

Each module should have clear responsibilities.

## 6.3 Database Design

Suggested core entities:

1. User
2. Organisation
3. OrganisationMember
4. Location
5. Commodity
6. CommodityAttribute
7. Listing
8. ListingAttribute
9. Offer
10. Order
11. OrderItem
12. Transaction
13. Payment
14. Notification

Use proper foreign keys, indexes, unique constraints and database transactions.

The data model must support multiple commodities without requiring a database redesign whenever a new commodity is introduced.

---

# 7. API Development Standards

All backend APIs should follow REST conventions.

Examples:

- POST /api/v1/auth/register
- POST /api/v1/auth/login
- GET /api/v1/users
- GET /api/v1/organisations
- POST /api/v1/organisations
- GET /api/v1/commodities
- POST /api/v1/listings
- GET /api/v1/listings
- GET /api/v1/listings/:id
- PUT /api/v1/listings/:id

Requirements:

- Consistent response structure.
- Proper HTTP status codes.
- Centralised error handling.
- Request validation.
- Authentication and authorisation middleware.
- Pagination for listing endpoints.
- Search and filtering support.
- API versioning.
- OpenAPI documentation.

Swagger documentation should be maintained alongside API development.

Postman collections should be created for API testing.

---

# 8. Security and Code Quality

Follow modern development practices.

Requirements:

- Secure password hashing.
- Authentication and role-based authorisation.
- Input validation.
- Protection against SQL injection.
- Environment-based configuration.
- No hardcoded credentials.
- Centralised logging.
- Proper error handling.
- Rate limiting for sensitive endpoints.
- Secure handling of user data.
- Consistent naming conventions.

Code quality tools:

- ESLint.
- Prettier.
- Git.
- Automated tests.
- GitHub Actions.

Avoid unnecessary code duplication.

Keep controllers, services, database access and validation logic separate.

Business logic should not be placed directly inside route handlers.

---

# 9. Development Roadmap

Development should happen incrementally.

## Phase 0 — Foundation and Architecture

Before adding major functionality:

1. Inspect the existing application.
2. Understand the existing frontend and backend.
3. Review the current database structure.
4. Identify architectural weaknesses.
5. Establish the modular backend structure.
6. Design the generic database model.
7. Configure Prisma migrations.
8. Define REST API conventions.
9. Configure Swagger/OpenAPI.
10. Configure ESLint and Prettier.
11. Establish automated testing.
12. Set up GitHub Actions.

Do not break existing functionality during refactoring.

## Phase 1 — Generalise Existing Application

1. Introduce commodity management.
2. Replace milk-specific terminology with generic commodity terminology where appropriate.
3. Introduce units of measurement.
4. Support multiple user roles.
5. Introduce organisation management.
6. Introduce location management.
7. Adapt existing stock functionality into generic listings.

Acceptance criteria:

- Existing users can still log in.
- Existing listings remain accessible.
- Admin can manage commodities.
- Sellers can create listings for different commodities.
- Buyers can view listings across commodities.
- Milk-specific attributes can be configured without hardcoding them into the common listing model.

## Phase 2 — Marketplace Improvements

1. Search listings.
2. Filter by commodity.
3. Filter by location.
4. Filter by price.
5. Filter by available quantity.
6. View seller profiles.
7. Add listing expiration.
8. Add listing history.
9. Buyer requirements: buyers publish what they want to buy (added later; a requirement is not an order).

## Phase 3 — Trading Workflow

1. Buyer enquiries.
2. Quantity requests.
3. Price negotiation.
4. Offer acceptance/rejection.
5. Order creation.
6. Order status management.
7. Partial fulfilment.
8. Transaction history.

## Phase 4 — Trust and Payment Tracking

1. Business verification.
2. Seller ratings.
3. Buyer ratings.
4. Payment records.
5. Dispute management.
6. Notifications.

## Phase 5 — Commodity-Specific Features

1. Milk quality testing.
2. Fat/SNF-based pricing.
3. Agricultural grading.
4. Moisture testing.
5. Commodity-specific pricing rules.
6. Collection centre management.
7. Integration with milk analysers where commercially justified.

## Phase 6 — Analytics

1. Supply analytics.
2. Demand analytics.
3. Commodity-wise transactions.
4. Location-wise supply.
5. Historical price trends.
6. Business performance reports.

---

# 10. Non-Functional Requirements

The application should be:

- Responsive and mobile-friendly.
- Easy to use for people with limited technical experience.
- Designed for low-bandwidth environments.
- Scalable as the number of users and commodities increases.
- Maintainable by a small development team.
- Secure.
- Testable.
- Easy to extend with new commodity types.

Avoid unnecessarily complicated UI and workflows.

Prioritise simple language, clear actions and minimal data entry.

---

# 11. Out of Scope for Initial MVP

The following should not be introduced prematurely:

- Online payment gateway.
- Automated delivery management.
- AI-based commodity pricing.
- Machine learning demand forecasting.
- Milk analyser hardware integration.
- Complex accounting.
- Microservices.
- Multi-country support.

These can be considered after the core marketplace has demonstrated real usage.

---

# 12. Product Success Criteria

The platform should eventually demonstrate:

- Active suppliers publishing listings.
- Active buyers discovering supply.
- Successful buyer-seller connections.
- Enquiries converting into confirmed trades.
- Completed transactions.
- Repeat usage by buyers and sellers.
- Expansion to additional commodities.

The most important initial business metric is not the number of registered users.

It is the number of genuine transactions facilitated by the platform.

---

# 13. Instructions for AI Coding Assistants / Developers

When working on this project:

1. Read and understand this PRD before making architectural decisions.
2. Inspect the existing codebase before modifying anything.
3. Preserve working functionality.
4. Do not implement all phases at once.
5. Work incrementally, one module or feature at a time.
6. Follow the established architecture and coding standards.
7. Write tests alongside implementation.
8. Update Swagger documentation whenever APIs change.
9. Update Postman collections when new endpoints are introduced.
10. Use database migrations for schema changes.
11. Do not introduce unnecessary dependencies.
12. Do not hardcode commodity-specific business rules into generic modules.
13. Explain significant architectural decisions before implementing them.
14. Ask for clarification when a business requirement is ambiguous.
15. Do not assume that a proposed feature is approved merely because it appears in the future roadmap.

**Development philosophy:**

Build a simple, reliable and extensible marketplace. Prioritise real business needs over unnecessary technical complexity.

**Final product direction:**

Start with milk trading in a limited geographical area. Validate the marketplace with real farmers, collection centres and buyers. Once the trading workflow is proven, expand to other agricultural commodities using the same underlying platform.
