# Authentication & User Management

## 1. Overview

User authentication in Quizard is primarily phone-number (MSISDN) based, catering to telecom carrier portals, direct mobile web visitors, and Telegram bot players. The system provisions standard Django-compatible `auth_user` and `authtoken_token` records alongside game-specific `quizapp_participantdetail` records.

---

## 2. Phone Number (MSISDN) Normalization

All inputs undergo strict normalization to ensure accounts are deduplicated regardless of dialing prefix formats:

```ts
export const normalizeMsisdn = (raw?: string | null): string => {
  if (!raw) return ''
  const digits = raw.replace(/\D/g, '')
  if (digits.startsWith('880') && digits.length === 13) return digits.slice(3)
  if (digits.startsWith('0') && digits.length === 11) return digits.slice(1)
  if (digits.length === 10) return digits
  return digits
}
```

- Input `+8801712345678` -> `1712345678`
- Input `01712345678`    -> `1712345678`
- Input `1712345678`     -> `1712345678`

When querying, the database verifies any variant (`msisdn`, `0${msisdn}`, `880${msisdn}`).

---

## 3. Quizard Curated Random Nickname Catalog

To protect user privacy and avoid exposing raw telephone numbers on public leaderboards, Quizard automatically assigns an exciting gamer nickname from a curated catalog of **100 titles**:

```ts
export const QUIZ_NICKNAMES = [
  'Quiz Falcon', 'Trivia Tiger', 'Brain Blitz', 'Quiz Comet', 'Game Genius',
  'Puzzle Pilot', 'Answer Ace', 'Knowledge Knight', 'Quiz Spark', 'Trivia Titan',
  'Brain Runner', 'Quiz Voyager', 'Puzzle Master', 'Game Ranger', 'Answer Arrow',
  // ... 100 titles total
]
```

### Generation Logic
```ts
export function getRandomName(uniqueNumber: number): string {
  const index = Math.floor(Math.random() * QUIZ_NICKNAMES.length)
  const name = QUIZ_NICKNAMES[index]
  return `${name} ${uniqueNumber}`
}
```
Examples: `"Quiz Falcon 15"`, `"Trivia Tiger 284941"`, `"Brain Blitz 10452"`.

---

## 4. Strict Database Uniqueness (`auth_user.first_name`)

1. **Unique Constraint:**
   The column `auth_user.first_name` enforces a PostgreSQL unique constraint:
   ```sql
   ALTER TABLE auth_user ADD CONSTRAINT auth_user_first_name_key UNIQUE (first_name);
   ```
2. **Atomic Provisioning:**
   During user registration in `loginWithMsisdn`, the ID is atomically retrieved from `auth_user_id_seq` so the unique random nickname is inserted directly on the initial `INSERT`:
   ```ts
   const nextIdRow = (await tx`select nextval(pg_get_serial_sequence('auth_user', 'id'))::int as id`)[0]
   const nextId = Number(nextIdRow.id)
   const randomName = getRandomName(nextId)
   const inserted = (await tx`
     insert into auth_user
       (id, username, password, first_name, last_name, email, is_staff,
        is_superuser, is_active, date_joined, last_login)
     values
       (${nextId}, ${msisdn}, '', ${randomName}, '', '', false, false, true,
        (now() at time zone 'Asia/Dhaka'), (now() at time zone 'Asia/Dhaka'))
     returning id, username, is_active, true as is_new_user
   `)[0]
   ```
   This prevents transient empty string (`''`) collisions on concurrent logins.

---

## 5. Participant Profile Provisioning

Every user participating in a portal (company ID) receives a `quizapp_participantdetail` record containing:
- `user_id`: Reference to `auth_user.id`
- `company_id`: Portal ID (e.g., `15` for web, `22` for telecom partner)
- `name`: Display name (defaults to `getRandomName(userId)`, editable by user)
- `name_is_custom`: `false` for system-generated nicknames, `true` when customized by the user
- `code`: 12-character unique referral code
- `is_verified`: Account verification status

---

## 6. Authentication & OTP Verification Endpoints

The Quizard platform uses passwordless authentication verified by SMS One-Time Passwords (OTP). When `ENABLE_LOGIN_OTP=true`, initiating a login dispatches a 6-digit OTP to the user's mobile number and requires verification before `is_verified: true` is established.

### 1. `POST /api/login` (or `/login`)
Authenticates or registers a user by MSISDN and dispatches an OTP if verification is enabled.

- **Request Body:**
  ```json
  {
    "msisdn": "01712345678",
    "portal": 15,
    "referCode": "REF123456789" // optional
  }
  ```
- **Response (when `ENABLE_LOGIN_OTP=true`):**
  ```json
  {
    "message": "OTP sent successfully! Please verify it.",
    "token": "4a7b9c2d...",
    "is_verified": false,
    "subURL": "",
    "isSubscribe": false,
    "isSubscribeTournament": false,
    "isSubscribeBcs": false,
    "isSubscribeSports": false,
    "isNewUser": true,
    "referralStatus": "applied",
    "referralXpAwarded": 50
  }
  ```

- **Frontend OTP Contract:**
  - `src/lib/auth.js` (`login` server action) checks `response.is_verified === false`.
  - The HTTP-only `auth_token` cookie is **STRICTLY NOT SET** while `is_verified === false`.
  - `login` returns `{ success: false, requiresOtp: true, msisdn, token, displayMsisdn, message }`.
  - `LoginModal.js` transitions into the OTP verification step, presenting a 6-digit numeric input, destination phone display, 60-second resend cooldown timer, and "Change number" option.

---

### 2. `POST /api/otp/verify` (or `/api/otpverify_api`, `/otp/verify`)
Verifies the submitted 6-digit OTP code.

- **Headers:** `Authorization: Token <token>` (or `Bearer <token>`)
- **Request Body:**
  ```json
  {
    "otp": "849201",
    "portal": 15,
    "msisdn": "01712345678" // optional if Authorization header is provided
  }
  ```
- **Validation Rules:**
  - The OTP must match `quizapp_participantdetail.otp` for the user and portal.
  - Expiry: Must be verified within `OTP_EXPIRY_SECONDS` (default: 300 seconds / 5 minutes) based on `updated_at` in Bangladesh Standard Time (`Asia/Dhaka`).
  - Whitelisted test MSISDNs in `OTP_TEST_MSISDNS` can verify with `OTP_TEST_FIXED_CODE` (default: `123456`).
- **Success Response (HTTP 200):**
  ```json
  {
    "message": "OTP verified successfully.",
    "token": "4a7b9c2d...",
    "is_verified": true,
    "isSubscribe": false,
    "isSubscribeTournament": false
  }
  ```
- **Session Establishment:**
  - Upon successful verification, `verifyOtp` server action sets the HTTP-only `auth_token` cookie.
  - Client stores `AuthToken` in `localStorage`, updates React data context, emits analytics, and closes the login modal.
- **Error Responses (HTTP 400):**
  - `{ "error": "Invalid OTP." }`
  - `{ "error": "OTP has expired. Please request a new code." }`
  - `{ "error": "No active OTP request found. Please request a new OTP." }`

---

### 3. `POST /api/otp/resend` (or `/otp/resend`)
Generates and dispatches a fresh 6-digit OTP to the user's phone.

- **Headers:** `Authorization: Token <token>`
- **Request Body:**
  ```json
  {
    "portal": 15,
    "msisdn": "01712345678" // optional if Authorization header is provided
  }
  ```
- **Rate-Limiting:**
  - Enforces a minimum cooldown between resends (`OTP_RESEND_COOLDOWN_SECONDS`, default: 60 seconds).
  - If requested too soon, returns **HTTP 429**:
    ```json
    {
      "error": "Please wait 45 seconds before requesting a new OTP.",
      "retryAfter": 45
    }
    ```
- **Success Response (HTTP 200):**
  ```json
  {
    "message": "OTP sent successfully! Please verify it.",
    "is_verified": false
  }
  ```

---

## 7. SMS Gateway Integration

The backend communicates with the dedicated telecom SMS gateway to deliver OTP text messages.

### Gateway Specification
- **Endpoint:** `http://103.177.125.106:7788/sendtext`
- **Method:** `GET`
- **Query Parameters:**
  - `apikey`: `<REVE_API_KEY>`
  - `secretkey`: `<REVE_SECRET_KEY>`
  - `callerID`: `QUIZARD`
  - `toUser`: Recipient MSISDN formatted with leading 0 (e.g. `01712345678`)
  - `messageContent`: URL-encoded message text
- **Message Content:**
  - Quizard Web (Portal 15): `Your OTP for https://www.quizard.live/ is {otp}. Please do not share OTP with anyone.`
  - Wordly (Portal 18): `Your OTP for https://wordly.quizard.live/ is {otp}. Please do not share OTP with anyone.`

### Environment Variables
| Variable | Description | Default |
| :--- | :--- | :--- |
| `ENABLE_LOGIN_OTP` | Toggle enforcement of OTP during login (`true` / `false`) | `false` |
| `SMS_GATEWAY_URL` | SMS Gateway endpoint URL | `http://103.177.125.106:7788/sendtext` |
| `SMS_GATEWAY_API_KEY`| API key for SMS gateway | `<REVE_API_KEY>` |
| `SMS_GATEWAY_SECRET_KEY` | Secret key for SMS gateway | `<REVE_SECRET_KEY>` |
| `SMS_GATEWAY_CALLER_ID` | Sender ID header registered with aggregator (Masking) | `QUIZARD` |
| `OTP_EXPIRY_SECONDS` | Time window before an OTP expires | `300` (5 minutes) |
| `OTP_RESEND_COOLDOWN_SECONDS` | Minimum delay between OTP resend attempts | `60` (1 minute) |
| `OTP_TEST_MSISDNS` | Comma-separated list of test numbers bypassing gateway | `1798533533,01867125111` |
| `OTP_TEST_FIXED_CODE` | Static verification code for test numbers | `123456` |

---

## 8. Database Schema & Bangladesh Standard Time

1. **Table:** `quizapp_participantdetail`
   - `otp` (`varchar(6)`): Stores the current unverified 6-digit OTP string. Cleared to `NULL` upon successful verification.
   - `passkey` (`varchar(255)`): Mirror of user's PBKDF2 hashed numeric passkey.
   - `is_verified` (`boolean`): Indicates whether the account has verified phone possession.
   - `updated_at` (`timestamp without time zone`): Set using PostgreSQL `(now() at time zone 'Asia/Dhaka')` to ensure all age and expiry comparisons strictly comply with Bangladesh Standard Time.
2. **Table:** `auth_user`
   - `passkey` (`varchar(255)`): PBKDF2 hashed numeric passkey (`pbkdf2:10000:<salt>:<hash>`).
   - `is_active` (`boolean`): Ensured `true` upon verification.
   - `last_login` (`timestamp without time zone`): Updated with `(now() at time zone 'Asia/Dhaka')`.

---

## 9. Current User & Session Endpoints

### 1. `GET /api/me` (or `/api/user/`)
Returns the currently authenticated user's credentials and participant profile.
- **Headers:** `Authorization: Token <token>` or `Bearer <token>`
- **Response:**
  ```json
  {
    "user": {
      "id": 284942,
      "username": "1712345678",
      "first_name": "Quiz Falcon 284942"
    },
    "has_passkey": true,
    "prompt_set_passkey": false
  }
  ```

### 2. `POST /api/logout`
Revokes the authenticated device token from `authtoken_token`.

---

## 10. Passkey (0-9) Authentication & Recovery

Users can configure a 4 to 6 digit numeric passkey (`0-9`) to streamline authentication and bypass SMS OTP delivery on recurring logins.

### Passkey Login & Registration Flow

```mermaid
flowchart TD
    A["User submits MSISDN (POST /api/login)"] --> B{"Has Passkey Set?"}
    B -- "No" --> C["Dispatch SMS OTP (Caller ID: QUIZARD)"]
    C --> D["User enters OTP (POST /api/otp/verify)"]
    D --> E["Login successful (prompt_set_passkey: true)"]
    E --> F["Frontend prompts user to set Passkey"]
    F --> G["User submits passkey (POST /api/passkey/set)"]
    G --> H["Passkey hashed with PBKDF2 & stored in DB"]
    
    B -- "Yes" --> I["Response: requires_passkey: true (NO SMS SENT)"]
    I --> J["Frontend displays Passkey Input (0-9)"]
    J --> K{"User knows passkey?"}
    K -- "Yes" --> L["POST /api/passkey/login"]
    L --> M["Authenticated session established"]
    K -- "Forgot" --> N["POST /api/passkey/forgot"]
    N --> O["SMS OTP dispatched to registered phone"]
    O --> P["POST /api/passkey/reset (OTP + new passkey)"]
    P --> M
```

### Endpoints

#### 1. Direct Passkey Login: `POST /api/passkey/login`
Authenticates a user using their 4-6 digit numeric passkey.
- **Request Body:**
  ```json
  {
    "msisdn": "01712345678",
    "passkey": "1234",
    "portal": 15
  }
  ```
- **Success Response (HTTP 200):**
  ```json
  {
    "token": "4a7b9c2d...",
    "is_verified": true,
    "has_passkey": true,
    "prompt_set_passkey": false,
    "message": "Login successful."
  }
  ```
- **Error Responses:**
  - HTTP 400: `{ "error": "Invalid passkey." }`
  - HTTP 400: `{ "error": "Passkey not configured for this account. Please log in using OTP." }`

#### 2. Set Passkey: `POST /api/passkey/set`
Sets or updates the numeric passkey for the authenticated session.
- **Headers:** `Authorization: Token <token>`
- **Request Body:**
  ```json
  {
    "passkey": "1234",
    "confirm_passkey": "1234",
    "portal": 15
  }
  ```
- **Validation Rules:**
  - Passkey must consist strictly of 4 to 6 numeric digits (`/^\d{4,6}$/`).
  - Hashed using PBKDF2 with a cryptographically random 16-byte salt and stored in `auth_user.passkey`.
- **Success Response (HTTP 200):**
  ```json
  {
    "success": true,
    "has_passkey": true,
    "prompt_set_passkey": false,
    "message": "Passkey set successfully."
  }
  ```

#### 3. Forgot Passkey: `POST /api/passkey/forgot`
Dispatches an SMS OTP with "QUIZARD" masking to the phone number when the user cannot remember their passkey.
- **Request Body:**
  ```json
  {
    "msisdn": "01712345678",
    "portal": 15
  }
  ```
- **Success Response (HTTP 200):**
  ```json
  {
    "success": true,
    "requires_otp": true,
    "message": "OTP sent successfully! Please verify it to reset your passkey."
  }
  ```

#### 4. Reset Passkey: `POST /api/passkey/reset`
Verifies the SMS OTP and immediately stores the new numeric passkey, authenticating the user in one step.
- **Request Body:**
  ```json
  {
    "msisdn": "01712345678",
    "otp": "849201",
    "new_passkey": "5678",
    "portal": 15
  }
  ```
- **Success Response (HTTP 200):**
  ```json
  {
    "success": true,
    "token": "4a7b9c2d...",
    "is_verified": true,
    "has_passkey": true,
    "prompt_set_passkey": false,
    "message": "Passkey reset successfully. You are now logged in."
  }
  ```

