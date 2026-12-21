# Prospect

A business discovery and prospecting prototype using Google Places. Requires Node.js 20.19+.

```sh
npm ci
GOOGLE_MAPS_API_KEY=your_server_key npm start
npm test
```

Enable Places API (New) and billing in the Google Cloud project. Restrict the **server** key and supply it through the server environment, not the browser. To use the optional interactive map, separately enable Maps JavaScript API and supply `GOOGLE_MAPS_BROWSER_KEY`: this is a **public browser key** and must have HTTP-referrer and API restrictions. Do not put the private server key in that variable. Coordinates can also be entered manually without a browser key. Set other optional limits as shown in `.env.example`; the app does not load `.env` files automatically.

## Available workflows

- Search up to five terms and text locations, paginate within the request limit, deduplicate by Place ID, and qualify with AND/OR three-valued logic.
- Apply service playbooks and optional search-term suggestions. Presets are editable and are not evidence that a business needs services.
- See configurable opportunity points based on observed ratings, review counts and limited website-audit findings. Unknown signals are not scored. Points are a heuristic, not a prediction of purchasing intent; review the individual signals and sources.
- Run an optional HTML-only homepage audit for a viewport meta tag, page title and image alt attributes, using the same public-address, robots.txt, size and redirect safeguards as website enrichment. This is not a complete accessibility, responsive-design, broken-link or performance audit.
- Create an editable, copyable research brief or outreach draft from current in-memory results. Drafts are not sent automatically. Review source facts and outreach laws before use.
- View an overview of categories in the current results and a local follow-up queue sorted by due date, with simple outcome counts. Rerunning an identical search reports newly seen Place IDs compared with the prior run; this is not proof that a business is new.
- Optionally select one centre and a radius of 5–50 km using Google Maps or coordinates. Text Search uses a location bias; known points outside the circle are filtered, and businesses without coordinates need review. Search results are ranked and limited by Google and are not exhaustive.
- Optionally filter by the earliest homepage snapshot returned by the Internet Archive CDX index, before or on/after a chosen date. This is not a deployment date: the site may predate the archive and a later snapshot does not establish that the site is new. When enabled, listed website homepage URLs are sent to the Internet Archive. The app checks at most 20 unique homepages per search, three concurrently; absent, failed, and skipped lookups are unknown. Archive evidence is held only with current results and is not included in exports. The date condition participates in the chosen AND/OR logic.
- Optionally check an individual listed website and up to one same-origin contact page for explicit `mailto:` and `tel:` links. The checker obeys robots.txt, avoids non-public IP addresses and pins resolved IPv4 addresses, limits responses and refuses redirects. Findings identify their page of origin and are labelled **publicly listed, ownership unverified**. No result does not prove absence. Website checks are limited per process. Results remain in memory unless you explicitly save the website contacts to browser-local lead records, along with their sources, verification labels, and check timestamps. Check website terms and applicable law before use; this feature does not establish that a website or contact belongs to a particular business.
- Save leads locally by Place ID, edit status, list, tags, assignee, follow-up date and notes, and record communication history. Fetch current Place Details for a saved lead on demand. Search configurations can be restored from local history.
- Export selected lead-management fields, Place IDs, and explicitly saved website contacts with provenance as CSV, Excel or PDF. Google Places content and unsaved website enrichment are deliberately excluded. CSV cells are escaped to mitigate spreadsheet formula injection.

Requests, searches and places returned are counted in memory and exposed in Settings. Rate-limit and service-unavailable responses receive up to two bounded retries; retries count against request limits. The monthly cap resets on process restart and is per process, so **it is not reliable billing or abuse protection**. Configure Google Cloud quotas and billing alerts separately.

## Data and capability notes

Google Places requests can incur charges depending on fields. No Google content is persisted by the server; in the browser Place IDs, user-authored lead metadata, search configurations, result Place IDs for manual comparison, score weights, and explicitly saved website contacts are retained. Review current Google Maps Platform terms, attribution, and applicable privacy law before deploying. Results require Google Maps attribution and must not be displayed on a non-Google map.

Places does not expose business emails or a definitive profile-completeness indicator. Omitted fields cannot establish absence: these criteria therefore evaluate to unknown unless a positive value disproves the negative criterion. Boolean AND/OR uses three-valued logic. Low review count means fewer than 10; low rating means below 3.5. A missing numeric field is unknown. No criteria means every returned place qualifies as an unfiltered result, not that it has any deficiency. Results marked Needs review should be manually verified.

## Current limitations

This is not a production-complete prospecting system. There is no authentication, server-side database or multi-user isolation, scheduled search, notifications, or durable billing accounting. The app is **not safe for public deployment**: endpoints have no authentication and anyone who can reach the server can consume its Google quota or invoke website checks. Leads are browser-local; assignee is a free-text label rather than a team account. Google results are held in memory only, so a reload requires fetching details again. Search is synchronous and progress is limited to a loading state; errors discard partial results. History stores configurations and counts, not Google content. The app does not check directories or social networks. There are no live CRM integrations, scheduled monitoring, background notifications, full website performance or broken-link tests, or comprehensive territory analysis; comparison is manual and limited to locally stored Place IDs. Research briefs and drafts are copyable text, not saved reports. No business data is fabricated.

References: [Text Search (New)](https://developers.google.com/maps/documentation/places/web-service/text-search), [Place Details (New)](https://developers.google.com/maps/documentation/places/web-service/place-details), [Places policies](https://developers.google.com/maps/documentation/places/web-service/policies).
