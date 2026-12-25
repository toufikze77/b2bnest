import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { OPERATOR, OPERATOR_NAME_AND_NUMBER } from '@/lib/operator';

// HMRC P7d (9 Nov 2026): every statement here is backed by the code or the database (docs/hmrc-p7d/README.md and
// docs/hmrc-p7/privacy-wording.md, which lists what was deliberately not published and why). No legal basis is named
// where none is confirmed, and nothing about roles, archives or deletion timelines that isn't proven.
export const PRIVACY_LAST_UPDATED = "25 December 2026";
export const PRIVACY_CONTACT = "info@b2bnest.online";
/** Google's required statement (Google API Services User Data Policy, Limited Use), word for word. */
export const GOOGLE_LIMITED_USE =
  "B2BNEST's use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements.";
export const GOOGLE_USER_DATA_POLICY_URL = "https://developers.google.com/terms/api-services-user-data-policy#additional_requirements_for_specific_api_scopes";

type Section = { id: string; title: string; intro?: string; items: React.ReactNode[] };

const PrivacyPolicy = () => {
  // Links such as /privacy#calendars (the calendar cards) open at that section.
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    try { document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView(); } catch { /* not a valid id */ }
  }, [hash]);
  const sections: Section[] = [
    {
      id: "collect",
      title: "Information we collect",
      items: [
        "Account information: your name, email address and sign-in details. If you turn on two-step sign-in, the authenticator app you set up.",
        "Business records you enter: for example invoices, quotes, expenses, payroll, customers, projects, notes, documents, rotas and time records, kept for your company.",
        "Usage of some features: for example which templates you view or use, and the AI credits you use.",
        "Communication data: messages you send to our support team.",
        "Payment records: your plan and payment status. Payments are handled by Stripe, our payment provider.",
        <span key="leads-collect">
          Enquiries from the Help assistant on our homepage: your name, email address, your marketing choice and the first question you
          asked. See <a href="#help-assistant-leads" className="text-blue-700 underline">Enquiries from the homepage Help assistant</a>.
        </span>,
      ],
    },
    {
      id: "use",
      title: "How we use your information",
      items: [
        "To provide the service your business asked for: your account, your company's records and the tools you use.",
        "To take payments for your plan and AI credits.",
        "To send you messages about your account, such as sign-in codes, invitations and replies to support requests. Marketing emails only if you agree, and you can opt out in Settings or from the email.",
        "To keep the service secure, and to keep security and tax records.",
        "To answer your questions and improve the service.",
      ],
    },
    {
      id: "sharing",
      title: "Information sharing",
      items: [
        "We do not sell, trade or rent your personal information.",
        "We share information with service providers who help us run the platform, only as needed for the feature you use. Your database, sign-in and file storage are hosted by Supabase in London (UK). Payments go through Stripe.",
        // docs/cleanup-1: every email an Edge Function sends goes through _shared/mail-provider.ts, which calls Resend only
        // (guarded by src/test/resendMail.test.ts). Sign-up and password emails are sent by Supabase Auth, not our code.
        "Emails our service sends, such as sign-in codes, invitations, support updates, documents you email to your customers and workflow emails, are delivered by Resend, our email delivery provider. Resend receives the recipient's address and the email itself. Emails to confirm your sign-up or reset your password are sent by our sign-in provider, Supabase.",
        <>
          Services you connect yourself (for example Google or Microsoft) receive data only when you connect them and use that
          feature. For calendars, see <a href="#calendars" className="text-blue-700 underline">Google Calendar and other calendar connections</a> below.
        </>,
        "When you use our HMRC features, we send information to HM Revenue & Customs (HMRC) for your business. See “Making Tax Digital and HMRC” below.",
        // docs/public-ai-help: each statement checked against supabase/functions/public-help-ai (handler.ts, index.ts),
        // src/lib/publicHelpAi.ts and docs/public-ai-help/proposal.sql. The training statement relies on OpenAI's API
        // terms and on the owner's OpenAI organisation settings (data sharing turned off), confirmed by the owner.
        <span key="help-ai" id="help-assistant-ai">
          <strong>The Help assistant on our homepage.</strong> When its AI answers are switched on, a question it can't answer from its
          fixed answers is sent to our AI provider, OpenAI, to answer it. Questions you type here are sent to OpenAI to answer them, so
          don't include personal or confidential information. We send OpenAI the question only, never who you are or your internet
          address. OpenAI does not use data sent through its API to train its models, and data sharing with OpenAI is turned off in our
          account. To limit how many questions can be asked, once the AI is asked a question your browser keeps a random identifier,
          and we count questions per day for that identifier and for your internet address. We store only a one-way keyed code made from
          each, never the identifier, the address or your question. We keep only today's and yesterday's counts (UTC); older counts are
          deleted the next time anyone asks a question. We don't keep the answers, or any question after your first. Before the first AI
          answer we ask for your name and email: see <a href="#help-assistant-leads" className="text-blue-700 underline">Enquiries from
          the homepage Help assistant</a>.
        </span>,
        "We may disclose information if the law requires it.",
      ],
    },
    {
      // docs/leads-ai-spend: each statement checked against supabase/functions/public-help-ai (handler.ts: readLead, the lead
      // mode; nothing but the question goes to OpenAI), src/lib/leads.ts, src/components/assistant/LeadForm.tsx and
      // docs/leads-ai-spend/proposal.sql (public_leads columns, admin_* functions for super admins only, public_leads_purge
      // at 24 months after the last contact, lead_unsubscribe, admin_delete_lead). No marketing email is sent by this release.
      id: "help-assistant-leads",
      title: "Enquiries from the homepage Help assistant",
      items: [
        "What we collect: before the Help assistant's AI answers your first question, we ask for your name and email address. We keep them with a record of your marketing choice (whether you ticked the box, which version and language of the wording you saw, the page you were on and when), the first question you asked, and when you first and last used the assistant.",
        "Why: to answer your question and follow up about it. We send product news and offers only if you ticked the separate marketing box. Ticking it is optional and is not needed to use the assistant. Without it, we contact you only about your own question.",
        "Who sees it: our platform administrators, in our admin area. It is stored in our database (hosted by Supabase, see above). We don't send your name or email address to OpenAI or to anyone else. Your questions go to OpenAI to answer them, as described under Information sharing.",
        "If you later create a B2BNEST account with the same email address, our administrators can see that your enquiry became an account. The two records are not merged.",
        "How long we keep it: we delete these details 24 months after we were last in touch, meaning the last time you used the assistant or we contacted you.",
        <span key="leads-rights">
          Your choices: you can withdraw marketing consent at any time. Any product news email we send will include a link to unsubscribe,
          or you can email <a href="mailto:info@b2bnest.online" className="text-blue-700 underline">info@b2bnest.online</a>. You can also
          ask us to delete your details at any time at the same address.
        </span>,
      ],
    },
    {
      // Google OAuth verification (29 Nov 2026). Each statement checked against google-calendar-sync (plan.ts, google.ts,
      // index.ts forget_links), oauth-google-calendar, store_integration_tokens, the cards' Disconnect, data-rights
      // (tokens left out of downloads; rows deleted with the account), outlook-calendar-sync and calendar-feed.
      // Not claimed: that tokens are encrypted or kept out of the browser (they are only encoded, and the signed-in
      // person can read their own).
      id: "calendars",
      title: "Google Calendar and other calendar connections",
      intro:
        "You can show your B2BNEST tasks in your own calendar. Nothing happens unless you choose to connect a calendar.",
      items: [
        <>
          <strong>Google Calendar: what we access.</strong> Only if you press Connect on the Google Calendar card. We ask Google for one
          permission: <code>https://www.googleapis.com/auth/calendar.events.owned</code>. Google describes it as seeing, creating, changing and deleting events on
          Google calendars you own. B2BNEST uses it only to create, change and delete the events it made for your tasks, in your primary calendar.
        </>,
        <>
          <strong>What we read.</strong> Every event B2BNEST creates carries a hidden marker with your B2BNEST user ID and the task's ID. To
          avoid duplicates, we ask Google only for events with that marker, and from them we use only the event's ID, status, creation
          time and marker. We don't read, use or keep your other events.
        </>,
        <>
          <strong>What we send.</strong> For each of your tasks that has a due date and isn't done or archived: the title (with 📋 in front),
          the description (or &ldquo;Task from B2BNEST&rdquo;), the due date as an all-day event, a colour for the task's priority, and the
          hidden marker. Nothing else. When a task is done, archived or deleted, we delete its event.
        </>,
        <>
          <strong>What we keep.</strong> Your Google access and refresh tokens, when they expire, the permission Google granted, and your
          Google email address, name and picture if Google gives them to us. For each task, a link record: which Google event belongs to
          which task, and a short fingerprint of what we last sent. All of this is in our database, hosted by Supabase in London (UK).
          &ldquo;Download my data&rdquo; leaves the tokens out.
        </>,
        <>
          <strong>How we use it.</strong> Only to show your B2BNEST tasks in your calendar and keep them up to date. We don't use it for
          advertising, we don't sell it, we don't use it to train AI models, and our AI features don't receive it. No one at B2BNEST looks
          at it unless you ask us for help with it or the law requires it.
        </>,
        <>
          <strong>Stop and delete.</strong> Choose Disconnect on the Google Calendar card (Business tools &gt; Integrations): we delete your
          stored tokens at once, and ask our server to delete the link records. You can also remove B2BNEST's access at{" "}
          <a href="https://myaccount.google.com/permissions" className="text-blue-700 underline" target="_blank" rel="noopener noreferrer">myaccount.google.com/permissions</a>.
          The events already in your Google Calendar stay there until you delete them. If you delete your B2BNEST account, your tokens and
          link records are deleted with it.
        </>,
        <>
          <strong>{GOOGLE_LIMITED_USE}</strong> See the{" "}
          <a href={GOOGLE_USER_DATA_POLICY_URL} className="text-blue-700 underline" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>.
        </>,
        <>
          <strong>Microsoft Outlook Calendar</strong> works the same way, in your default Outlook calendar. The permission is{" "}
          <code>Calendars.ReadWrite</code>, plus Microsoft's sign-in permissions (<code>openid</code>, <code>profile</code>,{" "}
          <code>email</code>, <code>offline_access</code>) so we can show which account is connected and keep it connected. We send the same
          task details as for Google, without a colour, and read only the event's ID, creation time and marker. We keep the Microsoft tokens, the permission granted, and the email address and name from your
          Microsoft sign-in. Disconnect works the same way, and you can also remove B2BNEST's access in your Microsoft account settings.
        </>,
        <>
          <strong>Apple (iCloud) Calendar</strong> uses a private subscribe link instead of a sign-in. B2BNEST sends nothing to Apple: your
          calendar app fetches the link itself. Anyone with the link can see the titles, descriptions and due dates of your tasks, so don't
          share it. &ldquo;Regenerate link&rdquo; makes the old link stop working, and &ldquo;Turn off&rdquo; stops it. For the link we keep only
          whether it is on, its version number, and when it was made or last regenerated.
        </>,
        <>Questions about your calendar data: email {PRIVACY_CONTACT}.</>,
      ],
    },
    {
      id: "hmrc",
      title: "Making Tax Digital and HMRC",
      intro:
        "B2BNEST's HMRC features (connecting to HMRC, reading VAT obligations, sending a VAT return, and checking what HMRC holds) currently use HMRC's test environment only: nothing is filed with HMRC for real.",
      items: [
        <>
          <strong>Fraud prevention information.</strong> HMRC requires software that connects to its services to send fraud prevention
          information with each request. We send it only when you use an HMRC feature, and only to HMRC: a random device identifier that
          B2BNEST keeps in your browser; your browser's user agent; your screen size, scaling and colour depth and your window size; your
          time zone; your public IP address and the time of your request; whether you signed in with an authenticator app, when, and a
          one-way reference to it (never the code); and your B2BNEST user ID. We put it together for each request and don't store it
          ourselves. The device identifier stays in your browser until you clear its storage.
        </>,
        <>
          <strong>What we keep about your HMRC use.</strong> Your HMRC connection: an access token and a refresh token, encrypted, and
          who connected and when. When an owner or admin chooses Disconnect, the tokens are deleted at once. A record of each VAT
          return sent: the nine box figures, the period, the time, who sent it, HMRC's answer and receipt, and the last three digits of
          the VAT number. A security log of HMRC events (for example connected, refreshed, disconnected, refused): event codes and user
          IDs only, never tokens or HMRC's replies.
        </>,
        <>
          <strong>Records of returns sent can't be changed or deleted</strong>, by you or by us, so that there is a reliable record of
          what was sent to HMRC.
        </>,
        <>
          <strong>What HMRC shows you is not stored.</strong> When you look at what HMRC holds for a return, what you owe, what HMRC
          received or your penalties, we read it from HMRC at that moment and show it to you. We keep only a security log entry that the
          check happened and its result code, never the amounts. The receipt for a return is made from our record of what you sent,
          without asking HMRC again.
        </>,
      ],
    },
    {
      id: "retention",
      title: "How long we keep information",
      items: [
        "Your account and business records: while your account and your company exist, until you delete them (see “Your data: download and delete” below).",
        "HMRC connection tokens: only while your company stays connected to HMRC.",
        "Records of VAT returns sent and the HMRC security log: our retention period is 6 years after the end of the VAT period they relate to. For HMRC's test environment, the retention period is 12 months.",
        "Keeping your own VAT records is your business's legal duty, not ours. Download your data before you close your company or delete your account.",
      ],
    },
    {
      id: "security",
      title: "Data security",
      items: [
        "Data travels to and from B2BNEST encrypted (HTTPS).",
        "Each company's records are kept separate by database access rules: people only see the companies they belong to.",
        "HMRC tokens are encrypted, and never sent to your browser.",
        "You can protect your account with two-step sign-in using an authenticator app.",
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">Privacy Policy</h1>
          <p className="text-lg text-gray-600" data-testid="privacy-updated">Last updated: {PRIVACY_LAST_UPDATED}</p>
        </div>

        <Card className="bg-white shadow-lg mb-8">
          <CardContent className="p-8">
            <p className="text-lg text-gray-700 mb-6">
              B2BNEST is operated by {OPERATOR_NAME_AND_NUMBER}. This Privacy Policy explains what information we collect
              when you use B2BNEST, how we use it, how long we keep it, and how you can download or delete it.
            </p>
            <p className="text-gray-700">If anything here is unclear, email {PRIVACY_CONTACT}.</p>
          </CardContent>
        </Card>

        <div className="space-y-8">
          {sections.map((section) => (
            <Card key={section.id} id={section.id} className="bg-white shadow-lg scroll-mt-24" data-testid={`privacy-${section.id}`}>
              <CardHeader>
                <h2 className="text-2xl font-semibold leading-none tracking-tight text-gray-900">{section.title}</h2>
              </CardHeader>
              <CardContent>
                {section.intro && <p className="text-gray-700 mb-4">{section.intro}</p>}
                <ul className="space-y-3">
                  {section.items.map((item, i) => (
                    <li key={i} className="text-gray-700 flex items-start">
                      <span className="text-blue-600 mr-3 mt-1" aria-hidden="true">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}

          <Card className="bg-white shadow-lg" data-testid="privacy-your-data">
            <CardHeader>
              <h2 className="text-2xl font-semibold leading-none tracking-tight text-gray-900">Your data: download and delete</h2>
            </CardHeader>
            <CardContent className="space-y-4 text-gray-700">
              <p>
                Signed in, go to <Link to="/settings?tab=data" className="text-blue-700 underline">Settings &gt; Your data</Link>. For your
                protection, each of these asks you to sign in again (your password, or your authenticator code if you use one):
              </p>
              <ul className="space-y-3">
                <li className="flex items-start"><span className="text-blue-600 mr-3 mt-1" aria-hidden="true">•</span><span><strong>Download my data:</strong> a ZIP file of your own data.</span></li>
                <li className="flex items-start"><span className="text-blue-600 mr-3 mt-1" aria-hidden="true">•</span><span><strong>Download company data:</strong> a ZIP file of your company's records, including invoices, expenses, bills and VAT returns sent (company owners and admins).</span></li>
                <li className="flex items-start"><span className="text-blue-600 mr-3 mt-1" aria-hidden="true">•</span><span><strong>Close this company:</strong> the company and its records can no longer be used (company owners).</span></li>
                <li className="flex items-start"><span className="text-blue-600 mr-3 mt-1" aria-hidden="true">•</span><span><strong>Delete my account:</strong> your account is removed. Records of VAT returns sent and the HMRC security log are kept for the retention period above and show &ldquo;Deleted user&rdquo; instead of your name. If you are the last owner of a company that has other members, or you still have a paid subscription, you'll be asked to sort that out first.</span></li>
              </ul>
              <p>
                You can correct your details in the app at any time. For anything else, including a request we haven't covered here, email{" "}
                <strong>{PRIVACY_CONTACT}</strong>. We respond within one month.
              </p>
              <p>You can also complain to the Information Commissioner's Office (ico.org.uk).</p>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-blue-50 shadow-lg mt-8" data-testid="privacy-contact">
          <CardHeader>
            <h2 className="text-2xl font-semibold leading-none tracking-tight text-gray-900">Contact us</h2>
          </CardHeader>
          <CardContent>
            <p className="text-gray-700 mb-4">For any question about this Privacy Policy or your data, contact us:</p>
            <div className="space-y-2 text-gray-700">
              <p><strong>{OPERATOR.legalName}</strong> (Company No. {OPERATOR.companyNumber})</p>
              <p>Registered in {OPERATOR.jurisdiction}</p>
              <p>Email: {PRIVACY_CONTACT}</p>
              <p>Registered office: {OPERATOR.registeredOffice}</p>
            </div>
          </CardContent>
        </Card>
      </main>

      <Footer />
    </div>
  );
};

export default PrivacyPolicy;
