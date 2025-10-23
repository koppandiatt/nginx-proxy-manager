# API Key Feature for Nginx Proxy Manager

## Overview

This feature adds API key authentication to Nginx Proxy Manager, allowing programmatic access to the API for CI/CD pipelines and automation. API keys auto-renew when used regularly (within 30 days of expiration) and provide a secure way to manage proxies without user credentials.

## Features Implemented

### 1. Backend Components

#### Database Migration
- **File**: `backend/migrations/20251023000000_api_keys.js`
- Creates `api_key` table with fields:
  - `id`, `user_id`, `name`, `secret` (bcrypt hashed)
  - `expires_on` (defaults to 1 year), `last_used_on`
  - `created_on`, `modified_on`, `is_deleted`, `meta`

#### Models
- **File**: `backend/models/api_key.js`
- Objection.js model for API keys
- Automatic secret hashing using bcrypt
- Default 1-year expiration
- `verifyKey()` method for authentication

#### Internal Logic
- **File**: `backend/internal/api-key.js`
- `create()` - Generate new API key with format `npm_<40 random chars>`
- `getAll()` - List user's API keys
- `get()` - Get specific API key
- `delete()` - Soft delete API key
- `verifyKey()` - Verify API key and auto-renew if within 30 days of expiration

#### Authentication Middleware
- **Modified**: `backend/lib/express/jwt.js` - Extract API key from `X-Api-Key` header
- **Modified**: `backend/lib/express/jwt-decode.js` - Verify API key and generate JWT token

#### Permissions
- **Files**: `backend/lib/access/users-apikeys-*.json`
- Users can manage their own API keys
- Admins can manage any user's API keys

#### Routes
- **File**: `backend/routes/api_keys.js`
  - `GET /api/users/:user_id/api-keys` - List all API keys
  - `POST /api/users/:user_id/api-keys` - Create new API key
  - `DELETE /api/users/:user_id/api-keys/:key_id` - Delete API key
- **Modified**: `backend/routes/main.js` - Register API key routes

#### Proxy Host Enhancements
- **Modified**: `backend/internal/proxy-host.js`
  - `getByDomain(domain)` - Find proxy by domain name
  - `upsert(data)` - Create proxy or return existing (idempotent)
- **Modified**: `backend/routes/nginx/proxy_hosts.js`
  - `GET /api/nginx/proxy-hosts/check/:domain` - Check if proxy exists
  - `POST /api/nginx/proxy-hosts/upsert` - Create or get existing proxy

### 2. Frontend Components

#### API Client
- **Modified**: `frontend/js/app/api.js`
- Added methods:
  - `Api.Users.getApiKeys(user_id)`
  - `Api.Users.createApiKey(user_id, data)`
  - `Api.Users.deleteApiKey(user_id, key_id)`

#### API Keys Management UI
- **File**: `frontend/js/app/user/api-keys.js` - View controller
- **File**: `frontend/js/app/user/api-keys.ejs` - Template
- Features:
  - Create new API keys with descriptive names
  - View existing API keys with creation/usage/expiration dates
  - Copy newly created key to clipboard (shown only once)
  - Delete API keys
  - Usage instructions with curl examples

#### User List Integration
- **Modified**: `frontend/js/app/users/list/item.ejs` - Added "API Keys" menu item
- **Modified**: `frontend/js/app/users/list/item.js` - Added click handler
- **Modified**: `frontend/js/app/controller.js` - Added `showUserApiKeys()` method

## Usage Instructions

### Creating an API Key

1. Navigate to Users section (admin only or your own profile)
2. Click the dropdown menu on a user row
3. Select "API Keys"
4. Enter a descriptive name (e.g., "CI/CD Pipeline")
5. Click "Create API Key"
6. **Important**: Copy the key immediately - it's shown only once!
7. Store the key securely

### Using API Keys

Include the API key in the `X-Api-Key` header:

```bash
curl -H "X-Api-Key: npm_your_api_key_here" \
  https://your-npm-instance.com/api/nginx/proxy-hosts
```

### CI/CD Integration Examples

#### Check if Proxy Exists

```bash
DOMAIN="pr-${PR_NUMBER}.example.com"
API_KEY="npm_your_api_key_here"
NPM_URL="https://your-npm-instance.com"

# Check if proxy exists
response=$(curl -s -H "X-Api-Key: ${API_KEY}" \
  "${NPM_URL}/api/nginx/proxy-hosts/check/${DOMAIN}")

exists=$(echo $response | jq -r '.exists')

if [ "$exists" == "true" ]; then
  echo "Proxy already exists"
else
  echo "Proxy does not exist"
fi
```

#### Create or Get Existing Proxy (Upsert)

This endpoint is idempotent - it will create a new proxy if it doesn't exist, or return the existing one if it does. Perfect for CI/CD pipelines!

```bash
DOMAIN="pr-${PR_NUMBER}.example.com"
BACKEND_IP="10.0.0.100"
BACKEND_PORT="3000"
API_KEY="npm_your_api_key_here"
NPM_URL="https://your-npm-instance.com"

# Create or get existing proxy
response=$(curl -s -X POST \
  -H "X-Api-Key: ${API_KEY}" \
  -H "Content-Type: application/json" \
  -d "{
    \"domain_names\": [\"${DOMAIN}\"],
    \"forward_host\": \"${BACKEND_IP}\",
    \"forward_port\": ${BACKEND_PORT},
    \"certificate_id\": 0,
    \"ssl_forced\": false,
    \"caching_enabled\": false,
    \"block_exploits\": true,
    \"allow_websocket_upgrade\": true,
    \"access_list_id\": 0,
    \"advanced_config\": \"\",
    \"enabled\": true,
    \"http2_support\": false,
    \"hsts_enabled\": false,
    \"hsts_subdomains\": false
  }" \
  "${NPM_URL}/api/nginx/proxy-hosts/upsert")

# Check HTTP status
http_code=$(curl -s -o /dev/null -w "%{http_code}" \
  -X POST \
  -H "X-Api-Key: ${API_KEY}" \
  -H "Content-Type: application/json" \
  -d "{...}" \
  "${NPM_URL}/api/nginx/proxy-hosts/upsert")

if [ "$http_code" == "201" ]; then
  echo "New proxy created"
elif [ "$http_code" == "200" ]; then
  echo "Proxy already exists, using existing one"
else
  echo "Error: HTTP $http_code"
  exit 1
fi
```

#### GitHub Actions Example

```yaml
name: Deploy PR Preview

on:
  pull_request:
    types: [opened, synchronize]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Create Proxy for PR
        env:
          NPM_API_KEY: ${{ secrets.NPM_API_KEY }}
          NPM_URL: ${{ secrets.NPM_URL }}
        run: |
          DOMAIN="pr-${{ github.event.pull_request.number }}.example.com"

          curl -X POST \
            -H "X-Api-Key: ${NPM_API_KEY}" \
            -H "Content-Type: application/json" \
            -d "{
              \"domain_names\": [\"${DOMAIN}\"],
              \"forward_host\": \"10.0.0.100\",
              \"forward_port\": 3000,
              \"certificate_id\": 0,
              \"ssl_forced\": false,
              \"block_exploits\": true,
              \"enabled\": true
            }" \
            "${NPM_URL}/api/nginx/proxy-hosts/upsert"

          echo "Preview URL: https://${DOMAIN}"
```

### API Key Security

- API keys are hashed using bcrypt (13 rounds) - same as passwords
- Keys are only shown once upon creation
- Keys expire after 1 year by default
- Auto-renewal: Keys used within 30 days of expiration automatically renew for another year
- Users can only manage their own keys (admins can manage all keys)

### API Endpoints

#### API Key Management
- `GET /api/users/:user_id/api-keys` - List all API keys for a user
- `POST /api/users/:user_id/api-keys` - Create new API key
  - Body: `{ "name": "Description" }`
  - Returns: `{ "id": 1, "name": "...", "key": "npm_...", "expires_on": "..." }`
- `DELETE /api/users/:user_id/api-keys/:key_id` - Delete an API key

#### Proxy Management
- `GET /api/nginx/proxy-hosts/check/:domain` - Check if proxy exists
  - Returns: `{ "exists": true/false, "host": {...} }`
- `POST /api/nginx/proxy-hosts/upsert` - Create or get existing proxy
  - Returns HTTP 201 for new, 200 for existing
  - Same body as `POST /api/nginx/proxy-hosts`

## Database Schema

```sql
CREATE TABLE api_key (
  id INT PRIMARY KEY AUTO_INCREMENT,
  created_on DATETIME NOT NULL,
  modified_on DATETIME NOT NULL,
  user_id INT NOT NULL,
  name VARCHAR(100) NOT NULL,
  secret VARCHAR(255) NOT NULL,  -- bcrypt hashed
  expires_on DATETIME NULL,
  last_used_on DATETIME NULL,
  is_deleted INT NOT NULL DEFAULT 0,
  meta JSON NULL,
  FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
);
```

## Testing

### Manual Testing

1. **Create API Key**:
   - Login to NPM admin interface
   - Go to Users → [Your User] → API Keys
   - Create a new key
   - Copy the key value

2. **Test Authentication**:
   ```bash
   curl -H "X-Api-Key: npm_your_key" \
     http://localhost:81/api/
   ```

3. **Test Proxy Check**:
   ```bash
   curl -H "X-Api-Key: npm_your_key" \
     http://localhost:81/api/nginx/proxy-hosts/check/test.example.com
   ```

4. **Test Proxy Upsert**:
   ```bash
   curl -X POST \
     -H "X-Api-Key: npm_your_key" \
     -H "Content-Type: application/json" \
     -d '{
       "domain_names": ["test.example.com"],
       "forward_host": "192.168.1.100",
       "forward_port": 8080,
       "certificate_id": 0,
       "ssl_forced": false,
       "block_exploits": true,
       "enabled": true
     }' \
     http://localhost:81/api/nginx/proxy-hosts/upsert
   ```

### Migration

To apply the database migration:

```bash
# Run migrations
npm run migrate

# Or manually
npx knex migrate:latest
```

## Files Changed/Created

### Backend
- `backend/migrations/20251023000000_api_keys.js` (new)
- `backend/models/api_key.js` (new)
- `backend/internal/api-key.js` (new)
- `backend/routes/api_keys.js` (new)
- `backend/lib/access/users-apikeys-create.json` (new)
- `backend/lib/access/users-apikeys-list.json` (new)
- `backend/lib/access/users-apikeys-get.json` (new)
- `backend/lib/access/users-apikeys-delete.json` (new)
- `backend/routes/main.js` (modified)
- `backend/lib/express/jwt.js` (modified)
- `backend/lib/express/jwt-decode.js` (modified)
- `backend/internal/proxy-host.js` (modified)
- `backend/routes/nginx/proxy_hosts.js` (modified)

### Frontend
- `frontend/js/app/user/api-keys.js` (new)
- `frontend/js/app/user/api-keys.ejs` (new)
- `frontend/js/app/api.js` (modified)
- `frontend/js/app/controller.js` (modified)
- `frontend/js/app/users/list/item.js` (modified)
- `frontend/js/app/users/list/item.ejs` (modified)

## Future Enhancements

- Custom expiration dates for API keys
- Scoped API keys (read-only, specific proxies, etc.)
- API key usage statistics
- Rate limiting per API key
- Webhook support for proxy creation events
