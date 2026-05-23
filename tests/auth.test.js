const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

// Setup env vars antes de importar app
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_at_least_32_characters_long_for_validation';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_at_least_32_characters_long_for_validation';
process.env.MONGODB_URI = 'mongodb://localhost/test'; // Override after MongoMemoryServer starts

let app;
let mongoServer;

describe('Auth Endpoints', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri();
    await mongoose.connect(process.env.MONGODB_URI);
    
    // Importar app después de configurar BD
    delete require.cache[require.resolve('../src/server')];
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    const User = require('../src/models/User');
    await User.deleteMany({});
  });

  describe('POST /auth/signup', () => {
    it('should create a new user with valid data', async () => {
      const User = require('../src/models/User');
      
      const user = await User.create({
        email: 'test@example.com',
        username: 'testuser',
        passwordHash: 'Password123!'
      });

      expect(user._id).toBeDefined();
      expect(user.email).toBe('test@example.com');
      expect(user.plan).toBe('free');
    });

    it('should hash the password', async () => {
      const User = require('../src/models/User');
      const user = await User.create({
        email: 'test2@example.com',
        username: 'testuser2',
        passwordHash: 'Password123!'
      });

      const userWithPass = await User.findById(user._id).select('+passwordHash');
      expect(userWithPass.passwordHash).not.toBe('Password123!');
      expect(userWithPass.passwordHash.startsWith('$2')).toBe(true); // bcrypt
    });

    it('should compare password correctly', async () => {
      const User = require('../src/models/User');
      const user = await User.create({
        email: 'test3@example.com',
        username: 'testuser3',
        passwordHash: 'Password123!'
      });

      const userWithPass = await User.findById(user._id).select('+passwordHash');
      expect(await userWithPass.comparePassword('Password123!')).toBe(true);
      expect(await userWithPass.comparePassword('WrongPass')).toBe(false);
    });
  });

  describe('JWT Tokens', () => {
    it('should generate valid tokens', () => {
      const { generateTokens, verifyAccessToken } = require('../src/utils/jwt');
      
      const user = { _id: 'abc123', email: 'a@b.c', username: 'test', plan: 'free' };
      const { accessToken, refreshToken } = generateTokens(user);
      
      expect(accessToken).toBeDefined();
      expect(refreshToken).toBeDefined();
      
      const decoded = verifyAccessToken(accessToken);
      expect(decoded.userId).toBe('abc123');
      expect(decoded.email).toBe('a@b.c');
    });
  });

  describe('Encryption', () => {
    it('should encrypt and decrypt correctly', () => {
      const { encrypt, decrypt } = require('../src/utils/encryption');
      
      const original = 'sensitive_kick_token_12345';
      const encrypted = encrypt(original);
      const decrypted = decrypt(encrypted);
      
      expect(encrypted).not.toBe(original);
      expect(decrypted).toBe(original);
    });
  });
});
