const axios = require('axios');
const logger = require('../utils/logger');

const SENDGRID_API = 'https://api.sendgrid.com/v3';
const FROM_EMAIL = process.env.SENDGRID_FROM_EMAIL || 'noreply@kickvoixe.dev';
const FROM_NAME = 'KickVoixe';

const sendEmail = async ({ to, subject, html, text }) => {
  if (!process.env.SENDGRID_API_KEY) {
    logger.warn('SendGrid not configured, skipping email');
    return false;
  }

  try {
    await axios.post(
      `${SENDGRID_API}/mail/send`,
      {
        personalizations: [{ to: [{ email: to }] }],
        from: { email: FROM_EMAIL, name: FROM_NAME },
        subject,
        content: [
          { type: 'text/plain', value: text || '' },
          { type: 'text/html', value: html }
        ]
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.SENDGRID_API_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    logger.info(`Email sent to ${to}: ${subject}`);
    return true;
  } catch (err) {
    logger.error('Email send failed:', err.response?.data || err.message);
    return false;
  }
};

// ============ TEMPLATES ============

const emailTemplate = (title, content, buttonText, buttonUrl) => `
<!DOCTYPE html>
<html><body style="font-family:'Helvetica Neue',Arial,sans-serif;margin:0;padding:0;background:#050805;color:#fff;">
  <div style="max-width:600px;margin:0 auto;padding:40px 20px;">
    <div style="background:linear-gradient(135deg,#0A0F0A,#050805);border:1px solid rgba(0,255,65,0.12);border-radius:20px;padding:40px;">
      <div style="text-align:center;margin-bottom:30px;">
        <div style="display:inline-block;font-size:24px;font-weight:800;">
          <span style="color:#00FF41;">Kick</span>Voixe
        </div>
      </div>
      <h1 style="color:#fff;font-size:24px;margin:0 0 20px;">${title}</h1>
      <div style="color:rgba(255,255,255,0.8);font-size:15px;line-height:1.6;margin-bottom:30px;">
        ${content}
      </div>
      ${buttonText && buttonUrl ? `
        <div style="text-align:center;margin:30px 0;">
          <a href="${buttonUrl}" style="display:inline-block;background:#00FF41;color:#000;padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:700;text-transform:uppercase;">
            ${buttonText}
          </a>
        </div>
      ` : ''}
      <div style="margin-top:40px;padding-top:20px;border-top:1px solid rgba(0,255,65,0.12);color:rgba(255,255,255,0.4);font-size:12px;text-align:center;">
        © 2026 KickVoixe. Todos los derechos reservados.
      </div>
    </div>
  </div>
</body></html>`;

const sendWelcomeEmail = (user) => {
  return sendEmail({
    to: user.email,
    subject: '🎤 ¡Bienvenido a KickVoixe!',
    html: emailTemplate(
      `¡Hola ${user.displayName || user.username}!`,
      `<p>Bienvenido a <strong>KickVoixe</strong> 🎉</p>
       <p>Ya puedes empezar a crear voces IA increíbles para tu stream en Kick.</p>
       <p>Tienes <strong>30 voces gratis</strong> para empezar.</p>`,
      'Ir al Dashboard',
      `${process.env.FRONTEND_URL}/dashboard.html`
    )
  });
};

const sendPasswordReset = (user, resetToken) => {
  const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;
  return sendEmail({
    to: user.email,
    subject: '🔐 Recuperar contraseña - KickVoixe',
    html: emailTemplate(
      'Recuperar contraseña',
      `<p>Recibimos una solicitud para resetear tu contraseña.</p>
       <p>Si no fuiste tú, ignora este email.</p>
       <p>Este link expira en 1 hora.</p>`,
      'Resetear Contraseña',
      resetUrl
    )
  });
};

const sendVoiceReady = (user, voice) => {
  return sendEmail({
    to: user.email,
    subject: `✨ Tu voz "${voice.name}" está lista`,
    html: emailTemplate(
      `Voz lista para usar`,
      `<p>Tu voz <strong>${voice.name}</strong> terminó de entrenarse y está lista. 🎉</p>
       <p>Ya puedes usarla en tu stream de Kick.</p>`,
      'Probar Voz',
      `${process.env.FRONTEND_URL}/dashboard.html`
    )
  });
};

const sendSubscriptionConfirmation = (user, plan) => {
  return sendEmail({
    to: user.email,
    subject: `🎉 ¡Bienvenido a ${plan}!`,
    html: emailTemplate(
      'Suscripción activa',
      `<p>Tu suscripción a <strong>${plan}</strong> está activa.</p>
       <p>Disfruta de todas las funciones Pro.</p>`,
      'Ver mi plan',
      `${process.env.FRONTEND_URL}/settings`
    )
  });
};

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendPasswordReset,
  sendVoiceReady,
  sendSubscriptionConfirmation
};
