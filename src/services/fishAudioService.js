const axios = require('axios');
const FormData = require('form-data');
const logger = require('../utils/logger');

const FISH_AUDIO_API = process.env.FISH_AUDIO_API_URL || 'https://api.fish-audio.com';

const client = axios.create({
  baseURL: FISH_AUDIO_API,
  timeout: 60000,
  headers: {
    'Authorization': `Bearer ${process.env.FISH_AUDIO_API_KEY}`,
    'Accept': 'application/json'
  }
});

/**
 * Sube audio para entrenar una voz clonada
 * @param {Buffer} audioBuffer - Audio file buffer
 * @param {string} filename - Original filename
 * @param {object} metadata - { title, description, language }
 */
const createVoiceModel = async (audioBuffer, filename, metadata = {}) => {
  try {
    const form = new FormData();
    form.append('voices', audioBuffer, { filename, contentType: 'audio/mpeg' });
    form.append('title', metadata.title || 'Untitled Voice');
    if (metadata.description) form.append('description', metadata.description);
    form.append('train_mode', 'fast');
    form.append('visibility', 'private');
    form.append('type', 'tts');

    const response = await client.post('/model', form, {
      headers: { ...form.getHeaders() },
      maxContentLength: 50 * 1024 * 1024,  // 50MB
      maxBodyLength: 50 * 1024 * 1024
    });

    return {
      modelId: response.data._id || response.data.id,
      status: response.data.state || 'training',
      title: response.data.title,
      createdAt: response.data.created_at
    };
  } catch (err) {
    logger.error('Fish Audio create model failed:', err.response?.data || err.message);
    throw new Error(`Voice training failed: ${err.response?.data?.message || err.message}`);
  }
};

/**
 * Consulta el estado de un modelo en entrenamiento
 */
const getModelStatus = async (modelId) => {
  try {
    const response = await client.get(`/model/${modelId}`);
    return {
      modelId: response.data._id || response.data.id,
      status: response.data.state, // pending, training, trained, failed
      progress: response.data.progress || 0,
      error: response.data.error
    };
  } catch (err) {
    logger.error('Fish Audio status check failed:', err.response?.data || err.message);
    throw new Error('Failed to check model status');
  }
};

/**
 * Genera TTS usando un modelo de voz
 * @param {object} params - { text, modelId, speed, format }
 * @returns {Buffer} Audio buffer
 */
const generateTTS = async ({ text, modelId, speed = 1.0, pitch = 0, format = 'mp3', emotion = 'neutral' }) => {
  try {
    const response = await client.post('/v1/tts', {
      text,
      reference_id: modelId,
      format,
      mp3_bitrate: 128,
      sample_rate: 44100,
      chunk_length: 200,
      normalize: true,
      latency: 'normal',
      ...(speed !== 1.0 && { speed }),
      ...(pitch !== 0 && { pitch })
    }, {
      responseType: 'arraybuffer',
      timeout: 30000
    });

    return {
      audioBuffer: Buffer.from(response.data),
      contentType: response.headers['content-type'] || 'audio/mpeg',
      sizeBytes: response.data.byteLength
    };
  } catch (err) {
    let errorMessage = err.message;
    if (err.response?.data) {
      try {
        const errorData = JSON.parse(Buffer.from(err.response.data).toString());
        errorMessage = errorData.message || errorData.error || errorMessage;
      } catch (e) {
        // Si no es JSON, usar mensaje genérico
      }
    }
    logger.error('Fish Audio TTS failed:', errorMessage);
    throw new Error(`TTS generation failed: ${errorMessage}`);
  }
};

/**
 * Genera TTS con streaming (para baja latencia)
 */
const generateTTSStream = async ({ text, modelId, speed = 1.0 }) => {
  try {
    const response = await client.post('/v1/tts', {
      text,
      reference_id: modelId,
      format: 'mp3',
      latency: 'balanced',
      ...(speed !== 1.0 && { speed })
    }, {
      responseType: 'stream',
      timeout: 30000
    });

    return response.data; // Stream object
  } catch (err) {
    logger.error('Fish Audio stream TTS failed:', err.message);
    throw new Error('TTS streaming failed');
  }
};

/**
 * Lista los modelos del usuario en Fish Audio
 */
const listModels = async () => {
  try {
    const response = await client.get('/model', {
      params: { self: true, page_size: 100 }
    });
    return response.data.items || [];
  } catch (err) {
    logger.error('Fish Audio list models failed:', err.message);
    throw new Error('Failed to list models');
  }
};

/**
 * Elimina un modelo de Fish Audio
 */
const deleteModel = async (modelId) => {
  try {
    await client.delete(`/model/${modelId}`);
    return true;
  } catch (err) {
    logger.warn('Fish Audio delete model failed:', err.message);
    return false;
  }
};

/**
 * Estima la duración aproximada del audio generado
 * (palabras / 150 wpm * 60 segundos)
 */
const estimateDuration = (text, speed = 1.0) => {
  const words = text.trim().split(/\s+/).length;
  const baseDuration = (words / 150) * 60; // 150 palabras por minuto
  return Math.ceil(baseDuration / speed);
};

module.exports = {
  createVoiceModel,
  getModelStatus,
  generateTTS,
  generateTTSStream,
  listModels,
  deleteModel,
  estimateDuration
};
