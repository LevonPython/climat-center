const { notifyNewBooking, notifyNewQuizSubmission } = require('../src/services/requestNotifier');

const BOOKING = {
  id: 'b1',
  user_name: 'Անի',
  phone: '+37494000000',
  service_title: 'Օդորակիչների մաքրում',
  work_types: ['repair', 'cleaning'],
  date: '2027-01-15',
  time: '14:30:00',
  address: 'Երևան',
  problem_description: null,
  source_page: '/usluga/remont'
};

describe('request emails', () => {
  const oldEnv = { ...process.env };
  const oldFetch = global.fetch;

  beforeEach(() => {
    process.env = {
      ...oldEnv,
      RESEND_API_KEY: 're_test',
      NOTIFY_EMAIL_FROM: 'Center <requests@example.am>',
      NOTIFY_EMAIL_TO: 'one@example.am, two@example.am'
    };
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, text: async () => '' }));
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(() => {
    process.env = oldEnv;
    global.fetch = oldFetch;
  });

  const sentEmail = () => JSON.parse(global.fetch.mock.calls[0][1].body);

  test('a booking email carries everything the team needs to call back', async () => {
    expect(await notifyNewBooking(BOOKING)).toBe(true);

    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer re_test');
    expect(init.headers['Idempotency-Key']).toBe('booking-b1');

    const email = sentEmail();
    expect(email.from).toBe('Center <requests@example.am>');
    expect(email.to).toEqual(['one@example.am', 'two@example.am']);
    expect(email.subject).toBe('Նոր հայտ: Անի, +37494000000');
    expect(email.text.split('\n')).toEqual([
      'Անուն: Անի',
      'Հեռախոս: +37494000000',
      'Ծառայություն: Օդորակիչների մաքրում',
      'Աշխատանք: Վերանորոգում, Մաքրում',
      'Ցանկալի օր: 2027-01-15',
      'Ցանկալի ժամ: 14:30',
      'Հասցե: Երևան',
      'Էջ: /usluga/remont'
    ]);
  });

  test('a quiz email carries the answers, and ignores anything that is not text', async () => {
    await notifyNewQuizSubmission({
      id: 'q1',
      answers_json: { problem: 'Не морозит', acType: { nested: true } },
      contact_info: { phone: '+37494000000' }
    });

    const email = sentEmail();
    expect(email.subject).toBe('Նոր հարցում: +37494000000');
    expect(email.text).toBe('Հեռախոս: +37494000000\nԽնդիր: Не морозит');
  });

  test('line breaks in a name cannot reach the subject', async () => {
    await notifyNewBooking({ ...BOOKING, user_name: 'Անի\r\nBcc: x@example.am' });
    expect(sentEmail().subject).not.toMatch(/[\r\n]/);
  });

  test('nothing is sent until every setting is filled in', async () => {
    delete process.env.NOTIFY_EMAIL_TO;
    expect(await notifyNewBooking(BOOKING)).toBe(false);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('a refusal or a lost connection is logged, not thrown', async () => {
    global.fetch = jest.fn(async () => ({ ok: false, status: 403, text: async () => 'domain is not verified' }));
    expect(await notifyNewBooking(BOOKING)).toBe(false);

    global.fetch = jest.fn(async () => {
      throw new TypeError('fetch failed');
    });
    expect(await notifyNewBooking(BOOKING)).toBe(false);
    expect(console.error).toHaveBeenCalledTimes(2);
  });
});
