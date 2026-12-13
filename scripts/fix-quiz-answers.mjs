import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const env = {};
fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).forEach((line) => {
  const index = line.indexOf('=');
  if (index > 0) env[line.slice(0, index).trim()] = line.slice(index + 1).trim();
});

const supabase = createClient(
  env.VITE_SUPABASE_URL,
  env.VITE_SUPABASE_ANON_KEY,
);

// Re-seeds the private answer keys through admin_set_question_key, so the
// script must sign in as an admin or trainer (TEST_EMAIL / TEST_PASSWORD).
// Canonical correct answers copied from course_content.md, keyed by quiz title.
const ANSWERS = {
  'Module 1 Quiz: Effective Workplace Communication': [
    'To share information clearly and support teamwork',
    'Maintaining eye contact',
    'Paying attention and trying to understand the speaker',
    'Use simple and specific language',
    'Email',
    'Listen carefully and ask questions if needed',
    'Stay calm and clarify the issue',
    'Listening to others and respecting their views',
    'It can influence how a message is understood',
    'Repeat or summarise the instruction to check understanding',
  ],
  'Module 2 Quiz: Email and Professional Messaging': [
    'To briefly describe the purpose of the email',
    'Dear Sir,',
    'The main message written clearly and politely',
    'Check that the correct file is attached',
    'Sending a brief update to a colleague',
    'Good afternoon. I have completed the report and shared it for your review.',
    'For a formal message with an attachment',
    'Sending a message to the wrong person',
    'It may expose sensitive company information',
    'To identify the sender and provide relevant details',
  ],
  'Module 3 Quiz: Teamwork and Collaboration': [
    'People working together towards a shared goal',
    'Shared objectives and cooperation',
    'By allowing employees to share knowledge and solve problems together',
    'Inform the relevant team member or supervisor',
    'Completing assigned work within the agreed deadline',
    'Discuss the issue calmly and consider solutions',
    'Help someone improve their work',
    'Listen and consider how to improve',
    'Keeping commitments and communicating honestly',
    'So that responsibilities are clear and work can be coordinated',
  ],
  'Module 4 Quiz: Workplace Etiquette': [
    'Professional behaviour and standards followed at work',
    'Joining meetings on time',
    'Inform the relevant person as early as possible',
    'Listening when they are speaking',
    'Check the meeting time and prepare relevant material',
    'Mute your microphone when appropriate',
    'Acknowledge it and take corrective action',
    'A company attendance policy',
    'To maintain respectful and appropriate workplace relationships',
    'Treating others respectfully and cooperating',
  ],
  'Workplace Communication & Professional Etiquette — Final Assessment': [
    'Politely ask questions and confirm the details',
    'Clear messages, active listening and respectful responses',
    'A formal email with a clear subject and the report attached',
    'Check the recipient, wording and any attachments',
    'Discuss the options respectfully and agree on a practical solution',
    'Offer help to colleagues if appropriate',
    'Listen carefully and consider applying the suggestion',
    'Inform the relevant person as soon as possible',
    'Pay attention and avoid unnecessary interruptions',
    'Acknowledge the error, inform the relevant person and correct it',
  ],
};

async function main() {
  const email = process.argv[2] || env.TEST_EMAIL;
  const password = process.argv[3] || env.TEST_PASSWORD;
  if (!email || !password) {
    throw new Error('Set TEST_EMAIL and TEST_PASSWORD in .env.local (or pass email and password) before running this script.');
  }
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) {
    console.log('sign in failed:', signInError.message);
    process.exit(1);
  }

  const { data: quizzes, error: quizError } = await supabase
    .from('quizzes')
    .select('id,title');
  if (quizError) {
    console.log('quiz fetch failed:', quizError.message);
    process.exit(1);
  }

  let updated = 0;
  let checked = 0;
  let problems = 0;

  for (const quiz of quizzes ?? []) {
    const expected = ANSWERS[quiz.title];
    if (!expected) {
      console.log('SKIP (no canonical answers):', quiz.title);
      continue;
    }

    const { data: questions, error: questionError } = await supabase
      .from('questions')
      .select('id,position,options')
      .eq('quiz_id', quiz.id)
      .order('position', { ascending: true });
    if (questionError) {
      console.log('question fetch failed:', quiz.title, questionError.message);
      problems += 1;
      continue;
    }

    if ((questions ?? []).length !== expected.length) {
      console.log(
        'LENGTH MISMATCH:',
        quiz.title,
        questions?.length,
        'vs',
        expected.length,
      );
      problems += 1;
    }

    for (const question of questions ?? []) {
      const answer = expected[question.position - 1];
      if (!answer) continue;
      const options = Array.isArray(question.options) ? question.options : [];
      const index = options.findIndex((option) => option === answer);
      checked += 1;

      if (index === -1) {
        console.log(
          'NOT FOUND:',
          quiz.title,
          'Q' + question.position,
          '-',
          JSON.stringify(answer),
          'in',
          JSON.stringify(options),
        );
        problems += 1;
        continue;
      }

      const { error: updateError } = await supabase.rpc(
        'admin_set_question_key',
        { p_question_id: question.id, p_correct_index: index },
      );
      if (updateError) {
        console.log(
          'UPDATE FAILED:',
          quiz.title,
          'Q' + question.position,
          updateError.message,
        );
        problems += 1;
      } else {
        updated += 1;
      }
    }
  }

  console.log(
    `checked ${checked} questions, updated ${updated}, problems ${problems}`,
  );
  await supabase.auth.signOut({ scope: 'local' });
  if (problems > 0) process.exit(1);
}

main();
