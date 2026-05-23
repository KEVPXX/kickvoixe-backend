process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_at_least_32_characters_long_for_validation';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_at_least_32_characters_long_for_validation';

describe('Helpers', () => {
  it('should build pagination correctly', () => {
    const { buildPagination } = require('../src/utils/helpers');
    
    const pagination = buildPagination(2, 10, 50);
    expect(pagination.page).toBe(2);
    expect(pagination.limit).toBe(10);
    expect(pagination.total).toBe(50);
    expect(pagination.totalPages).toBe(5);
    expect(pagination.hasNext).toBe(true);
    expect(pagination.hasPrev).toBe(true);
    expect(pagination.skip).toBe(10);
  });

  it('should generate unique username', () => {
    const { generateUsername } = require('../src/utils/helpers');
    
    const u1 = generateUsername('john@example.com');
    const u2 = generateUsername('john@example.com');
    
    expect(u1).toMatch(/^john_[a-z0-9]{4}$/);
    expect(u1).not.toBe(u2); // Random suffix
  });

  it('should sanitize user object', () => {
    const { sanitizeUser } = require('../src/utils/helpers');
    
    const user = {
      _id: '123',
      email: 'a@b.c',
      passwordHash: 'secret',
      kickAccessToken: 'token',
      __v: 0
    };
    
    const sanitized = sanitizeUser(user);
    expect(sanitized.email).toBe('a@b.c');
    expect(sanitized.passwordHash).toBeUndefined();
    expect(sanitized.kickAccessToken).toBeUndefined();
    expect(sanitized.__v).toBeUndefined();
  });
});

describe('Constants & Plans', () => {
  it('should have correct plan limits', () => {
    const { PLANS, PLAN_LIMITS } = require('../src/config/constants');
    
    expect(PLAN_LIMITS[PLANS.FREE].voices).toBe(30);
    expect(PLAN_LIMITS[PLANS.PRO_VOICES].voices).toBe(Infinity);
    expect(PLAN_LIMITS[PLANS.PRO_VOICES].price).toBe(1);
    expect(PLAN_LIMITS[PLANS.PRO_DESIGN].price).toBe(20);
    expect(PLAN_LIMITS[PLANS.PRO_DESIGN].designPanel).toBe(true);
  });
});

describe('Errors', () => {
  it('should create custom API errors with status codes', () => {
    const {
      APIError,
      ValidationError,
      UnauthorizedError,
      NotFoundError,
      ConflictError
    } = require('../src/utils/helpers');
    
    expect(new APIError('msg', 400).statusCode).toBe(400);
    expect(new ValidationError('msg').statusCode).toBe(422);
    expect(new UnauthorizedError().statusCode).toBe(401);
    expect(new NotFoundError().statusCode).toBe(404);
    expect(new ConflictError('msg').statusCode).toBe(409);
  });
});
