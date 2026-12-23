-- Only for a freshly migrated, empty chain-support-preview database.
-- No members or customer data. Review article drafts before publication.
INSERT INTO workspace (id, name, tagline, theme, accent, website, widget_origins, require_approval, who_can_post, anonymous_voting, status_emails, created_at)
VALUES ('default','Chain','Find help, share ideas and see what changed.','light','#735819','https://dev.chainpasswords.com','https://dev.chainpasswords.com',1,'members',0,0,unixepoch()*1000);
INSERT INTO status (workspace_id, key, label, color, kind, position, on_roadmap) VALUES
('default','open','Open','#ae7822','open',0,0),
('default','review','Awaiting review','#8755af','review',1,0),
('default','planned','Planned','#ae7822','planned',2,1),
('default','progress','In progress','#426bc6','progress',3,1),
('default','done','Shipped','#1f795e','done',4,1),
('default','closed','Closed','#707177','closed',5,0);
INSERT INTO board (id,workspace_id,name,description,position) VALUES
('features','default','Ideas','Suggest a change or vote for an existing idea.',0),
('questions','default','Questions','Ask a general question. Use the private form for problems with your account.',1);
INSERT INTO help_collection (workspace_id,slug,title,description,position) VALUES
('default','getting-help','Getting help','Choose where to ask and what to include.',0);
INSERT INTO help_article (workspace_id,collection_id,slug,title,excerpt,body,status,position) VALUES
('default',(SELECT id FROM help_collection WHERE workspace_id='default' AND slug='getting-help'),'report-a-problem','Report a problem privately','Tell us what went wrong without sharing anything from your vault.',
'Use the private report form under Contact support. You do not need a Chain account.' || char(10,10) || '## What to include' || char(10,10) || '1. Enter an email address where we can reach you.' || char(10) || '2. Tell us which device and app version you used.' || char(10) || '3. Describe what you did, what you expected and what happened instead.' || char(10,10) || 'Use a made-up example. Leave out passwords, recovery codes, sign-in links and anything copied from your vault. Keep your email address in the reply field, not in the report.' || char(10,10) || '## After you submit' || char(10,10) || 'Keep the report reference. If you need to follow up, include that reference instead of sending the same report again.', 'draft',0),
('default',(SELECT id FROM help_collection WHERE workspace_id='default' AND slug='getting-help'),'suggest-an-improvement','Suggest an improvement','Find an existing idea or share a public suggestion.',
'Open Feedback and search for the task you want to do. Try a shorter phrase if you do not find an exact match.' || char(10,10) || 'If an idea already covers your request, sign in to vote or add an example. Otherwise, choose Post idea and describe what you want to do and why it matters.' || char(10,10) || 'Approved posts are public. Use fictional examples and leave out personal information. For a problem with your account, use Contact support instead.' || char(10,10) || '## Follow progress' || char(10,10) || 'The roadmap shows which ideas are planned, in progress or shipped. A planned item has no promised release date. Check the changelog for release details.', 'draft',1);
