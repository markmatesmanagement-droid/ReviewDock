// Platforms that can trigger a review request through a webhook, with plain setup steps.
export type Preset = { key: string; label: string; events: string[]; steps: string[]; note?: string; filter?: { field: string; hint: string } };

export const PRESETS: Preset[] = [
  { key: 'shopify', label: 'Shopify', events: ['Order fulfilled', 'Order paid', 'Order created'],
    steps: ['In Shopify admin open Settings, then Notifications, then Webhooks, and choose Create webhook.', 'Pick the event (for example Order fulfillment), set the format to JSON, and paste the webhook URL below.', 'Save. Each new event now creates the customer and sends the review email.'],
    note: 'The order must include the customer email. Shopify menu names change from time to time.' },
  { key: 'clickup', label: 'ClickUp', events: ['Task completed', 'Task status changed', 'Task created'],
    steps: ['In ClickUp open Automations and create one: trigger "Status changes" (for example to Complete).', 'Choose the action "Call webhook" and paste the webhook URL below.', 'Keep the customer email in a task field called Email (a custom field or the task description line "email: name@site.com").'],
    note: 'ClickUp sends little customer data. If no email is found the run is logged as failed, and Zapier or Make can fill the gap.',
    filter: { field: 'status', hint: 'Only run when status is, for example: complete,closed' } },
  { key: 'salesforce', label: 'Salesforce', events: ['Lead updated', 'Opportunity closed won', 'Case closed'],
    steps: ['Build a Flow on the object (Lead, Opportunity or Case) that runs when the record is updated.', 'Add an HTTP callout action that POSTs JSON with Email, Name and Phone to the webhook URL below.', 'Salesforce Outbound Messages send SOAP XML, which this URL does not read. Use a Flow callout, or Zapier, Make or n8n in between.'],
    note: 'Salesforce needs the callout host added as a Named Credential or Remote Site first.',
    filter: { field: 'Status', hint: 'Only run when Status is, for example: Closed Won' } },
  { key: 'warmify', label: 'Warmify / GoHighLevel', events: ['Opportunity status changed', 'Contact tagged', 'Appointment completed', 'Invoice paid'],
    steps: ['Open Automation, then Workflows, and create a workflow with the trigger you want.', 'Add the action Webhook (Custom Webhook), method POST, and paste the webhook URL below.', 'Under custom data, include the contact email, name and phone. Publish the workflow.'] },
  { key: 'wix', label: 'Wix', events: ['Order fulfilled', 'Form submitted', 'Booking completed'],
    steps: ['In Wix open Automations and create one with your trigger (new order, booking, form).', 'If your plan offers an HTTP or webhook action, point it at the URL below. Otherwise connect Wix to Zapier or Make and send the data from there.', 'Velo code can also POST JSON to the URL with wix-fetch.'],
    note: 'Wix actions vary by plan, so Zapier or Make is the safest route.' },
  { key: 'hubspot', label: 'HubSpot', events: ['Deal closed won', 'Ticket closed', 'Contact updated'],
    steps: ['Create a workflow on Contacts, Deals or Tickets.', 'Add the action "Send a webhook" (Operations Hub), method POST, and paste the URL below.', 'Include the contact email, name and phone in the request body.'] },
  { key: 'woocommerce', label: 'WooCommerce', events: ['Order completed', 'Order created'],
    steps: ['In WordPress open WooCommerce, then Settings, then Advanced, then Webhooks, and add a webhook.', 'Topic: Order updated, delivery URL: the webhook URL below.', 'Use the filter below to run only when status is completed.'],
    filter: { field: 'status', hint: 'Only run when status is: completed' } },
  { key: 'zapier', label: 'Zapier / Make / n8n', events: ['Any trigger'],
    steps: ['Use any trigger in Zapier, Make or n8n (hundreds of CRMs and shops).', 'Add a Webhooks action: POST, payload type JSON, and paste the URL below.', 'Send at least email. Name, phone, employee and service are optional.'] },
  { key: 'custom', label: 'Custom (your own system)', events: ['Any event'],
    steps: ['From your own software send an HTTP POST with JSON to the URL below.', 'Example body: {"email":"jane@example.com","name":"Jane Doe","phone":"+15551234567","employee":"Ali","service":"Install"}'] },
];
export const presetOf = (k: string) => PRESETS.find((p) => p.key === k) || PRESETS[PRESETS.length - 1];
