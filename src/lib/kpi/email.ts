import nodemailer from 'nodemailer';
import { KpiEvaluation } from '@/types/kpi';
import { calculateKpiScoreSummaries, generateAnonymousKpiEmailHtml } from './scoring';

export { generateAnonymousKpiEmailHtml };

/**
 * Dispatch Anonymous KPI Email to Personnel
 */
export async function sendAnonymousKpiEmail(evaluation: KpiEvaluation): Promise<{
  success: boolean;
  mode: 'smtp' | 'simulated';
  recipientEmail: string;
  gmailComposeUrl: string;
  error?: string;
}> {
  const recipientEmail = evaluation.personnel?.email;
  if (!recipientEmail) {
    throw new Error('บุคลากรท่านนี้ยังไม่มีการระบุอีเมลในระบบ');
  }

  const isStaff = evaluation.personnel?.category === 'staff';
  const namePrefix = isStaff ? 'คุณ' : 'คุณครู';

  const subject = `[SVPortal] แจ้งผลการประเมินการปฏิบัติงาน (${evaluation.cycle?.title || 'ประจำรอบ'}) — ${namePrefix} ${evaluation.personnel?.name_th || ''}`;
  const htmlContent = generateAnonymousKpiEmailHtml(evaluation);

  const { supervisorTotal, finalGrade } = calculateKpiScoreSummaries(evaluation);
  const effectiveFinalScore =
    evaluation.final_score !== null && evaluation.final_score !== undefined
      ? Number(evaluation.final_score)
      : supervisorTotal;
  const effectiveFinalGrade = evaluation.final_grade || finalGrade;

  // Fallback direct Gmail compose URL
  const plainSummary = `เรียน ${namePrefix} ${evaluation.personnel?.name_th || ''}\n\nโรงเรียนสมคิดวิทยาขอแจ้งสรุปผลการประเมินการปฏิบัติงาน ${evaluation.cycle?.title || ''}\nระดับผลการประเมิน: เกรด ${effectiveFinalGrade} (${effectiveFinalScore.toFixed(2)}%)\n\nท่านสามารถเข้าสู่ระบบ SVPortal เพื่อตรวจสอบรายงานการประเมินและเรดาร์ชาร์ตฉบับเต็มได้ที่:\nhttps://sv-portal.somkidvittaya.ac.th/admin/kpi\n\n(อีเมลฉบับนี้เป็นรายงานอัตโนมัติ ไม่ระบุข้อมูลผู้ประเมิน)`;
  const gmailComposeUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    recipientEmail
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainSummary)}`;

  // 1. Check if SMTP credentials exist
  const gmailUser = process.env.GMAIL_USER || process.env.SMTP_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;

  if (gmailUser && gmailPass) {
    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: gmailUser,
          pass: gmailPass,
        },
      });

      await transporter.sendMail({
        from: `"ระบบประเมินผล โรงเรียนสมคิดวิทยา" <${gmailUser}>`,
        to: recipientEmail,
        subject,
        html: htmlContent,
      });

      return {
        success: true,
        mode: 'smtp',
        recipientEmail,
        gmailComposeUrl,
      };
    } catch (err: any) {
      console.warn('SMTP sending error, falling back to simulated mode:', err);
      // Fall through to simulated success with gmailComposeUrl
    }
  }

  // 2. Simulated mode (No credentials configured or offline fallback)
  return {
    success: true,
    mode: 'simulated',
    recipientEmail,
    gmailComposeUrl,
  };
}
