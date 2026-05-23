const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_at_least_32_characters_long_for_validation';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_at_least_32_characters_long_for_validation';

let mongoServer;

describe('Voice Model', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    const Voice = require('../src/models/Voice');
    await Voice.deleteMany({});
  });

  it('should create a voice with required fields', async () => {
    const Voice = require('../src/models/Voice');
    const userId = new mongoose.Types.ObjectId();
    
    const voice = await Voice.create({
      userId,
      name: 'My Voice',
      category: 'clone',
      language: 'es'
    });

    expect(voice._id).toBeDefined();
    expect(voice.name).toBe('My Voice');
    expect(voice.trainingStatus).toBe('pending');
    expect(voice.isPublic).toBe(false);
  });

  it('should not publish if not ready', async () => {
    const Voice = require('../src/models/Voice');
    const userId = new mongoose.Types.ObjectId();
    
    const voice = await Voice.create({
      userId,
      name: 'Test',
      category: 'clone'
    });

    await expect(voice.publish()).rejects.toThrow('Voice must be trained before publishing');
  });

  it('should toggle like correctly', async () => {
    const Voice = require('../src/models/Voice');
    const userId = new mongoose.Types.ObjectId();
    const liker = new mongoose.Types.ObjectId();
    
    const voice = await Voice.create({
      userId,
      name: 'Test',
      category: 'clone'
    });

    await voice.toggleLike(liker);
    expect(voice.likes).toBe(1);
    expect(voice.likedBy.length).toBe(1);

    await voice.toggleLike(liker);
    expect(voice.likes).toBe(0);
    expect(voice.likedBy.length).toBe(0);
  });

  it('should increment usage', async () => {
    const Voice = require('../src/models/Voice');
    const userId = new mongoose.Types.ObjectId();
    
    const voice = await Voice.create({
      userId,
      name: 'Test',
      category: 'clone'
    });

    expect(voice.usageCount).toBe(0);
    await voice.incrementUsage();
    expect(voice.usageCount).toBe(1);
    expect(voice.lastUsed).toBeDefined();
  });
});
