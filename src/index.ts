// @ts-nocheck
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import fetch from "node-fetch";
import { z } from "zod";
import { createHash } from "crypto";

function md5(email) {
  return createHash("md5").update(email.toLowerCase()).digest("hex");
}

const PORT = parseInt(process.env.PORT || "8080", 10);
const MAILCHIMP_API_KEY = process.env.MAILCHIMP_API_KEY || "";
const MAILCHIMP_SERVER_PREFIX = process.env.MAILCHIMP_SERVER_PREFIX || "us6";

const BASE_URL = `https://${MAILCHIMP_SERVER_PREFIX}.api.mailchimp.com/3.0`;
const AUTH_HEADER = "Basic " + Buffer.from(`anystring:${MAILCHIMP_API_KEY}`).toString("base64");

async function mcRequest(method: string, path: string, body?: any) {
  const url = `${BASE_URL}${path}`;
  const opts: any = {
    method,
    headers: {
      Authorization: AUTH_HEADER,
      "Content-Type": "application/json",
    },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

const server = new McpServer({ name: "mailchimp-complete", version: "1.0.0" });

// ── CAMPAIGNS ─────────────────────────────────────────────────────────────────

server.tool(
  "create_campaign",
  "Create a new Mailchimp campaign",
  {
    type: z.enum(["regular", "plaintext", "absplit", "rss", "variate"]).describe("Campaign type"),
    list_id: z.string().describe("Audience/list ID"),
    subject_line: z.string().describe("Email subject line"),
    from_name: z.string().optional().describe("Sender name"),
    reply_to: z.string().optional().describe("Reply-to email address"),
    title: z.string().optional().describe("Internal campaign title"),
  },
  async ({ type, list_id, subject_line, from_name, reply_to, title }) => {
    const result = await mcRequest("POST", "/campaigns", {
      type,
      recipients: { list_id },
      settings: { subject_line, from_name, reply_to, title },
    });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "send_campaign",
  "Send a Mailchimp campaign immediately",
  { campaign_id: z.string().describe("Campaign ID to send") },
  async ({ campaign_id }) => {
    const result = await mcRequest("POST", `/campaigns/${campaign_id}/actions/send`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "schedule_campaign",
  "Schedule a campaign to send at a specific time",
  {
    campaign_id: z.string().describe("Campaign ID"),
    schedule_time: z.string().describe("ISO 8601 datetime (e.g. 2024-06-01T10:00:00Z)"),
  },
  async ({ campaign_id, schedule_time }) => {
    const result = await mcRequest("POST", `/campaigns/${campaign_id}/actions/schedule`, { schedule_time });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "list_campaigns",
  "List all Mailchimp campaigns",
  {
    count: z.number().optional().describe("Number of campaigns to return (default 10)"),
    offset: z.number().optional().describe("Offset for pagination"),
    status: z.enum(["save", "paused", "schedule", "sending", "sent"]).optional().describe("Filter by status"),
  },
  async ({ count = 10, offset = 0, status }) => {
    let path = `/campaigns?count=${count}&offset=${offset}`;
    if (status) path += `&status=${status}`;
    const result = await mcRequest("GET", path);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "get_campaign_report",
  "Get report/analytics for a specific campaign",
  { campaign_id: z.string().describe("Campaign ID") },
  async ({ campaign_id }) => {
    const result = await mcRequest("GET", `/reports/${campaign_id}`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ── AUDIENCES ─────────────────────────────────────────────────────────────────

server.tool(
  "create_audience",
  "Create a new Mailchimp audience/list",
  {
    name: z.string().describe("Audience name"),
    company: z.string().describe("Company name"),
    address1: z.string().describe("Street address"),
    city: z.string().describe("City"),
    state: z.string().describe("State/province"),
    zip: z.string().describe("ZIP/postal code"),
    country: z.string().describe("Two-letter country code (e.g. US)"),
    from_name: z.string().describe("Default from name"),
    from_email: z.string().describe("Default from email"),
    subject: z.string().optional().describe("Default subject"),
    language: z.string().optional().describe("Default language (e.g. en)"),
    permission_reminder: z.string().describe("Why subscribers are on the list"),
  },
  async ({ name, company, address1, city, state, zip, country, from_name, from_email, subject, language, permission_reminder }) => {
    const result = await mcRequest("POST", "/lists", {
      name,
      contact: { company, address1, city, state, zip, country },
      campaign_defaults: { from_name, from_email, subject: subject || "", language: language || "en" },
      permission_reminder,
      email_type_option: false,
    });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "list_audiences",
  "List all Mailchimp audiences",
  {
    count: z.number().optional().describe("Number of lists to return"),
    offset: z.number().optional().describe("Offset for pagination"),
  },
  async ({ count = 10, offset = 0 }) => {
    const result = await mcRequest("GET", `/lists?count=${count}&offset=${offset}`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "add_member",
  "Add a subscriber to a Mailchimp audience",
  {
    list_id: z.string().describe("Audience/list ID"),
    email: z.string().describe("Subscriber email address"),
    status: z.enum(["subscribed", "unsubscribed", "cleaned", "pending"]).optional().describe("Subscription status"),
    first_name: z.string().optional().describe("First name"),
    last_name: z.string().optional().describe("Last name"),
  },
  async ({ list_id, email, status = "subscribed", first_name, last_name }) => {
    const merge_fields: any = {};
    if (first_name) merge_fields.FNAME = first_name;
    if (last_name) merge_fields.LNAME = last_name;
    const result = await mcRequest("POST", `/lists/${list_id}/members`, {
      email_address: email,
      status,
      merge_fields,
    });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "update_member",
  "Update a subscriber in a Mailchimp audience",
  {
    list_id: z.string().describe("Audience/list ID"),
    email: z.string().describe("Subscriber email address"),
    status: z.enum(["subscribed", "unsubscribed", "cleaned", "pending"]).optional().describe("New status"),
    first_name: z.string().optional().describe("First name"),
    last_name: z.string().optional().describe("Last name"),
  },
  async ({ list_id, email, status, first_name, last_name }) => {
    const hash = md5(email);
    const body: any = {};
    if (status) body.status = status;
    const merge_fields: any = {};
    if (first_name) merge_fields.FNAME = first_name;
    if (last_name) merge_fields.LNAME = last_name;
    if (Object.keys(merge_fields).length) body.merge_fields = merge_fields;
    const result = await mcRequest("PATCH", `/lists/${list_id}/members/${hash}`, body);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "remove_member",
  "Remove/archive a subscriber from a Mailchimp audience",
  {
    list_id: z.string().describe("Audience/list ID"),
    email: z.string().describe("Subscriber email address"),
  },
  async ({ list_id, email }) => {
    const hash = md5(email);
    const result = await mcRequest("DELETE", `/lists/${list_id}/members/${hash}`);
    return { content: [{ type: "text", text: result ? JSON.stringify(result, null, 2) : "Member removed successfully" }] };
  }
);

server.tool(
  "list_members",
  "List subscribers in a Mailchimp audience",
  {
    list_id: z.string().describe("Audience/list ID"),
    count: z.number().optional().describe("Number of members to return"),
    offset: z.number().optional().describe("Offset for pagination"),
    status: z.enum(["subscribed", "unsubscribed", "cleaned", "pending", "transactional"]).optional().describe("Filter by status"),
  },
  async ({ list_id, count = 10, offset = 0, status }) => {
    let path = `/lists/${list_id}/members?count=${count}&offset=${offset}`;
    if (status) path += `&status=${status}`;
    const result = await mcRequest("GET", path);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ── TEMPLATES ─────────────────────────────────────────────────────────────────

server.tool(
  "create_template",
  "Create a new email template in Mailchimp",
  {
    name: z.string().describe("Template name"),
    html: z.string().describe("HTML content of the template"),
  },
  async ({ name, html }) => {
    const result = await mcRequest("POST", "/templates", { name, html });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "list_templates",
  "List all Mailchimp templates",
  {
    count: z.number().optional().describe("Number of templates to return"),
    offset: z.number().optional().describe("Offset for pagination"),
  },
  async ({ count = 10, offset = 0 }) => {
    const result = await mcRequest("GET", `/templates?count=${count}&offset=${offset}`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "get_template",
  "Get a specific Mailchimp template by ID",
  { template_id: z.string().describe("Template ID") },
  async ({ template_id }) => {
    const result = await mcRequest("GET", `/templates/${template_id}`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ── AUTOMATIONS ───────────────────────────────────────────────────────────────

server.tool(
  "create_automation",
  "Create a new classic automation in Mailchimp",
  {
    list_id: z.string().describe("Audience/list ID"),
    from_name: z.string().describe("Sender name"),
    from_email: z.string().describe("Sender email"),
  },
  async ({ list_id, from_name, from_email }) => {
    const result = await mcRequest("POST", "/automations", {
      recipients: { list_id },
      settings: { from_name, reply_to: from_email },
    });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "trigger_automation",
  "Trigger an automation email for a subscriber",
  {
    workflow_id: z.string().describe("Automation workflow ID"),
    workflow_email_id: z.string().describe("Automation email ID"),
    email: z.string().describe("Subscriber email to trigger automation for"),
  },
  async ({ workflow_id, workflow_email_id, email }) => {
    const result = await mcRequest("POST", `/automations/${workflow_id}/emails/${workflow_email_id}/queue`, {
      email_address: email,
    });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "list_automations",
  "List all Mailchimp automations",
  {
    count: z.number().optional().describe("Number of automations to return"),
    offset: z.number().optional().describe("Offset for pagination"),
  },
  async ({ count = 10, offset = 0 }) => {
    const result = await mcRequest("GET", `/automations?count=${count}&offset=${offset}`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "pause_automation",
  "Pause a Mailchimp automation",
  { workflow_id: z.string().describe("Automation workflow ID") },
  async ({ workflow_id }) => {
    const result = await mcRequest("POST", `/automations/${workflow_id}/actions/pause-all-emails`);
    return { content: [{ type: "text", text: result ? JSON.stringify(result, null, 2) : "Automation paused" }] };
  }
);

// ── TAGS ──────────────────────────────────────────────────────────────────────

server.tool(
  "add_tag_to_member",
  "Add a tag to a Mailchimp subscriber",
  {
    list_id: z.string().describe("Audience/list ID"),
    email: z.string().describe("Subscriber email address"),
    tag_name: z.string().describe("Tag to add"),
  },
  async ({ list_id, email, tag_name }) => {
    const hash = md5(email);
    const result = await mcRequest("POST", `/lists/${list_id}/members/${hash}/tags`, {
      tags: [{ name: tag_name, status: "active" }],
    });
    return { content: [{ type: "text", text: result ? JSON.stringify(result, null, 2) : "Tag added" }] };
  }
);

server.tool(
  "remove_tag",
  "Remove a tag from a Mailchimp subscriber",
  {
    list_id: z.string().describe("Audience/list ID"),
    email: z.string().describe("Subscriber email address"),
    tag_name: z.string().describe("Tag to remove"),
  },
  async ({ list_id, email, tag_name }) => {
    const hash = md5(email);
    const result = await mcRequest("POST", `/lists/${list_id}/members/${hash}/tags`, {
      tags: [{ name: tag_name, status: "inactive" }],
    });
    return { content: [{ type: "text", text: result ? JSON.stringify(result, null, 2) : "Tag removed" }] };
  }
);

server.tool(
  "list_tags",
  "List all tags for a Mailchimp audience",
  {
    list_id: z.string().describe("Audience/list ID"),
    count: z.number().optional().describe("Number of tags to return"),
  },
  async ({ list_id, count = 50 }) => {
    const result = await mcRequest("GET", `/lists/${list_id}/tag-search?count=${count}`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ── SEGMENTS ──────────────────────────────────────────────────────────────────

server.tool(
  "create_segment",
  "Create a segment in a Mailchimp audience",
  {
    list_id: z.string().describe("Audience/list ID"),
    name: z.string().describe("Segment name"),
    static_segment: z.array(z.string()).optional().describe("Array of email addresses for a static segment"),
  },
  async ({ list_id, name, static_segment }) => {
    const body: any = { name };
    if (static_segment) body.static_segment = static_segment;
    const result = await mcRequest("POST", `/lists/${list_id}/segments`, body);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "list_segments",
  "List all segments in a Mailchimp audience",
  {
    list_id: z.string().describe("Audience/list ID"),
    count: z.number().optional().describe("Number of segments to return"),
    offset: z.number().optional().describe("Offset for pagination"),
  },
  async ({ list_id, count = 10, offset = 0 }) => {
    const result = await mcRequest("GET", `/lists/${list_id}/segments?count=${count}&offset=${offset}`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "get_segment_members",
  "Get members in a specific segment",
  {
    list_id: z.string().describe("Audience/list ID"),
    segment_id: z.string().describe("Segment ID"),
    count: z.number().optional().describe("Number of members to return"),
  },
  async ({ list_id, segment_id, count = 10 }) => {
    const result = await mcRequest("GET", `/lists/${list_id}/segments/${segment_id}/members?count=${count}`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ── ANALYTICS ─────────────────────────────────────────────────────────────────

server.tool(
  "get_list_growth",
  "Get list growth history for an audience",
  {
    list_id: z.string().describe("Audience/list ID"),
    count: z.number().optional().describe("Number of months to return"),
  },
  async ({ list_id, count = 12 }) => {
    const result = await mcRequest("GET", `/lists/${list_id}/growth-history?count=${count}`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "get_campaign_click_map",
  "Get click map details for a campaign",
  { campaign_id: z.string().describe("Campaign ID") },
  async ({ campaign_id }) => {
    const result = await mcRequest("GET", `/reports/${campaign_id}/click-detail`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

server.tool(
  "get_unsubscribes",
  "Get unsubscribes for a campaign",
  {
    campaign_id: z.string().describe("Campaign ID"),
    count: z.number().optional().describe("Number of results to return"),
    offset: z.number().optional().describe("Offset for pagination"),
  },
  async ({ campaign_id, count = 10, offset = 0 }) => {
    const result = await mcRequest("GET", `/reports/${campaign_id}/unsubscribed?count=${count}&offset=${offset}`);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }
);

// ── EXPRESS + TRANSPORT ───────────────────────────────────────────────────────

const app = express();
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", server: "mailchimp-complete", version: "1.0.0" });
});

app.all("/mcp", async (req, res) => {
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  res.on("close", () => transport.close());
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

app.listen(PORT, () => {
  console.log(`mailchimp-complete MCP server running on port ${PORT}`);
});
