Feature: API tests

Scenario: Stringify DTOs and DB models
	Given that DTOs and DB models should stringify
		When DTOs and DB models are output
		Then all DTOs and DB models should stringify cleanly

Scenario: Get version
	Given a request for the version
		When /version API endpoint is called
		Then port "5560" is used
			And version is returned
			And version is cached

Scenario: Get favicon
	Given that a browser makes a request for favicon
		When /favicon.ico API endpoint is called
		Then Nothing is returned

Scenario: Reject unauthenticated and invalid JWT requests
	Given an HTTP test client
		When /api/user is called without a token
		Then HTTP status 401 is returned
		When /api/user is called with an invalid token
		Then HTTP status 401 is returned
		When /api/user is called with an empty sub token
		Then HTTP status 401 is returned
		When /api/user is called with a token for a nonexistent user
		Then HTTP status 404 is returned

Scenario: Register, login, fetch, update, and evict user via HTTP
	Given an HTTP test client
		When /api/auth/register is called with valid data
		Then HTTP status 201 is returned
			And an access token is returned
		When /api/auth/register is called again with the same email
		Then HTTP status 409 is returned
		When /api/auth/login is called with wrong password
		Then HTTP status 401 is returned
		When /api/auth/login is called with valid credentials
		Then HTTP status 200 is returned
			And an access token is returned
		When /api/user is called twice with the access token
		Then HTTP status 200 is returned
			And user data is cached
			And seen timestamp advances
		When /api/user/update is called with a new avatarSeed
		Then HTTP status 200 is returned
			And updated user avatarSeed is returned
		When /api/user/update is called to clear avatarSeed
		Then HTTP status 200 is returned
			And cleared user avatarSeed is returned
		When /api/user/evict is called with the access token
		Then HTTP status 200 is returned
			And user data is not found in cache
		When /api/user/update is called after the user is deleted from DB
		Then HTTP status 404 is returned
		When /api/user/update is called with no fields
		Then HTTP status 400 is returned
		When /api/user/update is called with a new avatarType
		Then HTTP status 200 is returned
			And updated user avatarType is returned
		When /api/user/update is called with a new avatarSeed
		Then HTTP status 200 is returned
			And updated user avatarSeed is returned
		When /api/user/update is called to clear avatarSeed
		Then HTTP status 200 is returned
			And cleared user avatarSeed is returned

Scenario: Forgot and reset password via OTP
	Given an HTTP test client
		When /api/auth/forgot is called for an unknown email
		Then HTTP status 202 is returned
			And no OTP email is sent
		When /api/auth/reset is called for an unknown email
		Then HTTP status 400 is returned
		When /api/auth/reset is called for a user with no active OTP
		Then HTTP status 400 is returned
		When /api/auth/forgot is called for the registered user
		Then HTTP status 202 is returned
			And an OTP email is sent
		When the OTP is expired and /api/auth/reset is called
		Then HTTP status 400 is returned
			And the OTP record is locked and deleted
		When /api/auth/forgot is called again for the registered user
		Then HTTP status 202 is returned
			And an OTP email is sent
		When /api/auth/reset is called with a wrong OTP 3 times
		Then HTTP status 400 is returned
			And the OTP record is locked and deleted
		When /api/auth/forgot is called again for the registered user
		Then HTTP status 202 is returned
			And an OTP email is sent
		When /api/auth/forgot is called again for the registered user
		Then HTTP status 202 is returned
			And an OTP email is sent
		When /api/auth/reset is called with the valid OTP and new password
		Then HTTP status 204 is returned
		When /api/auth/login is called with the new password
		Then HTTP status 200 is returned
		When /api/auth/forgot is called and SMTP fails
		Then HTTP status 202 is returned

Scenario: Substance CRUD, streaks, and caching via HTTP
	Given an HTTP test client
		When /api/substances is called for a user with no substances
		Then HTTP status 200 is returned
			And JSON response is null
		When a substance is added via HTTP
		Then HTTP status 201 is returned
			And initial active streak is returned
		When /api/substances is called twice for that user
		Then HTTP status 200 is returned
			And substances are returned and cached
		When the substance is updated via HTTP
		Then HTTP status 200 is returned
			And updated substance is returned
		When the streak dates are updated via HTTP
		Then HTTP status 200 is returned
			And updated streak dates are returned
		When the substance is reset via HTTP
		Then HTTP status 200 is returned
			And a new active streak is started
		When the substance is deleted via HTTP
		Then HTTP status 200 is returned
			And substance is deleted

Scenario: Enforce per-user unique substance name, validate streak dates, and isolate users
	Given an HTTP test client
		When a substance is added via HTTP
		Then HTTP status 201 is returned
		When the same substance name is added again for the same user via HTTP
		Then HTTP status 409 is returned
		When a second substance is updated to match the first substance name via HTTP
		Then HTTP status 409 is returned
		When the same substance name is added for another user via HTTP
		Then HTTP status 201 is returned
		When a streak with a future date is updated via HTTP
		Then HTTP status 422 is returned
		When a streak is updated to start before the previous streak endDate via HTTP
		Then HTTP status 400 is returned
		When another user updates the created substance via HTTP
		Then HTTP status 404 is returned
		When another user resets the created substance via HTTP
		Then HTTP status 404 is returned
		When another user updates the created substance streak via HTTP
		Then HTTP status 404 is returned
		When another user deletes the created substance via HTTP
		Then HTTP status 404 is returned
		When a streak is updated when no active streak exists via HTTP
		Then HTTP status 404 is returned
		When a user with an outdated password hash logs in via HTTP
		Then HTTP status 200 is returned
			And the user's password hash is upgraded in the database
		When a race-condition IntegrityError occurs during registration via HTTP
		Then HTTP status 409 is returned
