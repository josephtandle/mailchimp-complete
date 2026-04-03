# Mailchimp Complete MCP Server

Stop manually building Mailchimp campaigns. Control your entire email marketing stack from your AI assistant.

## What it does

Mailchimp Complete gives your AI direct access to every major Mailchimp feature: campaigns, audiences, templates, automations, tags, segments, and analytics. Write a prompt, ship a campaign.

## Tools

| Category | Tools |
|----------|-------|
| Campaigns | `create_campaign`, `send_campaign`, `schedule_campaign`, `list_campaigns`, `get_campaign_report` |
| Audiences | `create_audience`, `list_audiences`, `add_member`, `update_member`, `remove_member`, `list_members` |
| Templates | `create_template`, `list_templates`, `get_template` |
| Automations | `create_automation`, `trigger_automation`, `list_automations`, `pause_automation` |
| Tags | `add_tag_to_member`, `remove_tag`, `list_tags` |
| Segments | `create_segment`, `list_segments`, `get_segment_members` |
| Analytics | `get_list_growth`, `get_campaign_click_map`, `get_unsubscribes` |

## Setup

### Required environment variables

| Variable | Description |
|----------|-------------|
| `MAILCHIMP_API_KEY` | Your Mailchimp API key (found in Account > Extras > API Keys) |
| `MAILCHIMP_SERVER_PREFIX` | Your server prefix from the Mailchimp URL (e.g. `us6`) |

### Finding your server prefix

Log into Mailchimp. Look at the URL: `https://us6.admin.mailchimp.com/` — the prefix is `us6`.

## Example prompts

- "Create a campaign called 'April Newsletter' for list abc123 with subject 'What's new in April'"
- "Add subscriber@example.com to audience xyz456"
- "Show me the click map for campaign campaign789"
- "List all subscribers tagged 'VIP' in segment seg123"
- "Pause automation workflow wf999"

## Built with MCPize

This server was built and deployed with [MCPize](https://mcpize.com) by [Masterminds HQ](https://mastermindshq.business).
