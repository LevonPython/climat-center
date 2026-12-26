const { sendTeamEmail } = require('../config/emailClient');

const WORK_LABELS = {
  repair: 'Վերանորոգում',
  install: 'Տեղադրում',
  purchase: 'Օդորակիչի գնում',
  cleaning: 'Մաքրում',
  other: 'Այլ'
};
const MAX_VALUE_LENGTH = 5000;
const MAX_SUBJECT_LENGTH = 150;

const hasText = (value) => typeof value === 'string' && value.trim() !== '';

function toText(rows) {
  return rows
    .filter(([, value]) => hasText(value))
    .map(([label, value]) => `${label}: ${value.trim().slice(0, MAX_VALUE_LENGTH)}`)
    .join('\n');
}

function toSubject(title, name, phone) {
  const who = [name, phone].filter(hasText).join(', ');
  return `${title}: ${who}`.replace(/\s+/g, ' ').slice(0, MAX_SUBJECT_LENGTH);
}

function notifyNewBooking(booking) {
  return sendTeamEmail({
    subject: toSubject('Նոր հայտ', booking.user_name, booking.phone),
    text: toText([
      ['Անուն', booking.user_name],
      ['Հեռախոս', booking.phone],
      ['Ծառայություն', booking.service_title],
      ['Աշխատանք', (booking.work_types || []).map((type) => WORK_LABELS[type] || type).join(', ')],
      ['Ցանկալի օր', booking.date],
      ['Ցանկալի ժամ', booking.time ? booking.time.slice(0, 5) : null],
      ['Հասցե', booking.address],
      ['Մեկնաբանություն', booking.problem_description],
      ['Էջ', booking.source_page]
    ]),
    idempotencyKey: `booking-${booking.id}`
  });
}

function notifyNewQuizSubmission({ id, answers_json: answers, contact_info: contact }) {
  return sendTeamEmail({
    subject: toSubject('Նոր հարցում', contact.name, contact.phone),
    text: toText([
      ['Անուն', contact.name],
      ['Հեռախոս', contact.phone],
      ['Խնդիր', answers.problem],
      ['Օդորակիչի տեսակ', answers.acType]
    ]),
    idempotencyKey: `quiz-${id}`
  });
}

module.exports = { notifyNewBooking, notifyNewQuizSubmission };
