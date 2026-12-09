// Brewly server demo for pushee-go: one CLI, one tiny webhook receiver.
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	pushee "github.com/pusheedotio/pushee-go"
)

const usage = `Brewly x Pushee (Go)

Usage: go run . <command> [args]

  seed                         upsert the 5 users (aliases + device tags), create 3 segments and 2 templates
  send-user <external_id>      send an "order ready" push to one user
  send-segment "<segment>"     send that segment's campaign ("Gold members", "Hamburg regulars", "Cold brew fans")
  send-template [product_id]   send the "Back in stock" template (default prod_beans_ethiopia) to the 5 users
  schedule                     schedule the happy-hour campaign for tomorrow 15:00 (each user's local time)
  list [limit] [pages]         recent notifications with delivery / open stats (default 5 per page, 2 pages)
  track <external_id>          record a server-side order_placed event
  identity-hash <external_id>  print the identity-verification hash
  webhooks                     webhook receiver on :8787 (POST /webhooks, POST /identity-hash)
  cleanup                      delete what seed created

Env: PUSHEE_API_KEY, PUSHEE_WEBHOOK_SECRET, PUSHEE_IDENTITY_SECRET (see .env.example)
`

// --- Brewly data -------------------------------------------------------------------------------------------------

type User struct {
	ExternalID string            `json:"external_id"`
	Name       string            `json:"name"`
	Email      string            `json:"email"`
	Tags       map[string]string `json:"tags"`
}

type Product struct {
	ID    string  `json:"id"`
	Name  string  `json:"name"`
	Price float64 `json:"price"`
}

type Store struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	City string `json:"city"`
}

type Segment struct {
	Name   string `json:"name"`
	Filter struct {
		Tag      string `json:"tag"`
		Relation string `json:"relation"`
		Value    string `json:"value"`
	} `json:"filter"`
}

type Template struct {
	Name  string `json:"name"`
	Title string `json:"title"`
	Body  string `json:"body"`
	URL   string `json:"url"`
}

type Campaign struct {
	Title   string `json:"title"`
	Body    string `json:"body"`
	URL     string `json:"url"`
	Segment string `json:"segment"`
}

type Brewly struct {
	App struct {
		Currency string `json:"currency"`
	} `json:"app"`
	Users     []User     `json:"users"`
	Products  []Product  `json:"products"`
	Stores    []Store    `json:"stores"`
	Segments  []Segment  `json:"segments"`
	Templates []Template `json:"templates"`
	Campaigns []Campaign `json:"campaigns"`
}

var (
	brewly Brewly
	ctx    = context.Background()
	client *pushee.Client
)

func findUser(externalID string) User {
	ids := []string{}
	for _, u := range brewly.Users {
		if u.ExternalID == externalID {
			return u
		}
		ids = append(ids, u.ExternalID)
	}
	fail("Unknown user %s. Known: %s", externalID, strings.Join(ids, ", "))
	return User{}
}

func findProduct(id string) *Product {
	for i := range brewly.Products {
		if brewly.Products[i].ID == id {
			return &brewly.Products[i]
		}
	}
	return nil
}

func storeFor(u User) Store {
	for _, s := range brewly.Stores {
		if s.City == u.Tags["city"] {
			return s
		}
	}
	return brewly.Stores[0]
}

func brewlyTemplate(name string) Template {
	for _, t := range brewly.Templates {
		if t.Name == name {
			return t
		}
	}
	fail("No template %q in brewly.json", name)
	return Template{}
}

var placeholder = regexp.MustCompile(`\{\{(\w+)\}\}`)

// render fills Brewly's {{placeholders}} on our side.
func render(text string, vars map[string]string) string {
	return placeholder.ReplaceAllStringFunc(text, func(m string) string { return vars[placeholder.FindStringSubmatch(m)[1]] })
}

// Pushee has no per-send template variables: templates use merge tags that read the device's tags.
// Brewly placeholders map to tags like this when a template is stored.
var mergeTags = map[string]string{
	"drink":      `{{ tag.favorite_drink | default: "coffee" }}`,
	"store":      `{{ tag.store | default: "your Brewly" }}`,
	"product":    `{{ tag.product | default: "Your favourite" }}`,
	"product_id": `{{ tag.product_id }}`,
}

func toMergeTags(text string) string {
	return placeholder.ReplaceAllStringFunc(text, func(m string) string {
		if tag, ok := mergeTags[placeholder.FindStringSubmatch(m)[1]]; ok {
			return tag
		}
		return m
	})
}

// toDefinition turns Brewly's {tag, relation, value} filter into a Pushee segment rule.
func toDefinition(s Segment) *pushee.SegmentDefinition {
	ops := map[string]string{"=": "eq", "!=": "neq", ">": "gt", "<": "lt"}
	op, ok := ops[s.Filter.Relation]
	if !ok {
		op = "eq"
	}
	return &pushee.SegmentDefinition{Match: "all", Rules: []pushee.SegmentRule{
		{Field: "tag:" + s.Filter.Tag, Op: op, Value: s.Filter.Value},
	}}
}

// --- Commands ----------------------------------------------------------------------------------------------------

func seed() error {
	for _, u := range brewly.Users {
		// A Pushee user is "everything under one external id": aliases can be set before any device exists.
		if _, err := client.Users.UpdateAliases(ctx, u.ExternalID, map[string]any{"email": u.Email}); err != nil {
			return err
		}
		// Tags live on devices. Tag every device that already signed in as this user.
		tags := map[string]any{}
		for k, v := range u.Tags {
			tags[k] = v
		}
		devices := 0
		it := client.Subscribers.Iter(ctx, &pushee.SubscriberListParams{ExternalID: u.ExternalID, Limit: 100})
		for it.Next() {
			if _, err := client.Subscribers.UpdateTags(ctx, it.Current().ID, tags); err != nil {
				return err
			}
			devices++
		}
		if err := it.Err(); err != nil {
			return err
		}
		hint := ""
		if devices == 0 {
			hint = " (sign in from a mobile demo to get one)"
		}
		fmt.Printf("user %s: alias email set, tags on %d device(s)%s\n", u.ExternalID, devices, hint)
	}

	segments, err := client.Segments.List(ctx)
	if err != nil {
		return err
	}
	for _, s := range brewly.Segments {
		if existing := segmentNamed(segments.Data, s.Name); existing != nil {
			fmt.Printf("segment %q exists (%s)\n", s.Name, existing.ID)
			continue
		}
		created, err := client.Segments.Create(ctx, &pushee.SegmentParams{Name: s.Name, Definition: toDefinition(s)})
		if err != nil {
			return err
		}
		fmt.Printf("segment %q created (%s)\n", s.Name, created.ID)
	}

	templates, err := client.Templates.List(ctx)
	if err != nil {
		return err
	}
	for _, t := range brewly.Templates {
		if existing := templateNamed(templates, t.Name); existing != nil {
			fmt.Printf("template %q exists (%s)\n", t.Name, existing.ID)
			continue
		}
		created, err := client.Templates.Create(ctx, &pushee.TemplateParams{
			Name:  t.Name,
			Title: toMergeTags(t.Title),
			Body:  toMergeTags(t.Body),
			Data:  map[string]any{"url": toMergeTags(t.URL)},
		})
		if err != nil {
			return err
		}
		fmt.Printf("template %q created (%s)\n", t.Name, created.ID)
	}
	return nil
}

func sendUser(externalID string) error {
	u := findUser(externalID)
	drink := "coffee"
	if p := findProduct("prod_" + u.Tags["favorite_drink"]); p != nil {
		drink = p.Name
	}
	t := brewlyTemplate("Order ready")
	vars := map[string]string{"drink": drink, "store": storeFor(u).Name}
	n, err := client.Notifications.Create(ctx, &pushee.NotificationParams{
		Title:       render(t.Title, vars),
		Body:        render(t.Body, vars),
		Data:        map[string]any{"url": t.URL},
		ExternalIDs: []string{u.ExternalID},
	})
	if err != nil {
		return err
	}
	printNotification("sent", n)
	return nil
}

func sendSegment(name string) error {
	var campaign *Campaign
	known := []string{}
	for i, c := range brewly.Campaigns {
		known = append(known, c.Segment)
		if strings.EqualFold(c.Segment, name) {
			campaign = &brewly.Campaigns[i]
		}
	}
	if campaign == nil {
		fail("No campaign for segment %q. Known: %s", name, strings.Join(known, ", "))
	}
	segment, err := findSegment(campaign.Segment)
	if err != nil {
		return err
	}
	n, err := client.Notifications.Create(ctx, &pushee.NotificationParams{
		Title:     campaign.Title,
		Body:      campaign.Body,
		Data:      map[string]any{"url": campaign.URL},
		SegmentID: segment.ID,
	})
	if err != nil {
		return err
	}
	printNotification("sent", n)
	return nil
}

func sendTemplate(productID string) error {
	p := findProduct(productID)
	if p == nil {
		fail("Unknown product %s", productID)
	}
	templates, err := client.Templates.List(ctx)
	if err != nil {
		return err
	}
	stored := templateNamed(templates, "Back in stock")
	if stored == nil {
		fail(`Template "Back in stock" not found. Run seed first.`)
	}
	// The variables: title and data replace the template's; the body comes from the template.
	t := brewlyTemplate("Back in stock")
	vars := map[string]string{"product": p.Name, "product_id": p.ID}
	ids := []string{}
	for _, u := range brewly.Users {
		ids = append(ids, u.ExternalID)
	}
	n, err := client.Notifications.Create(ctx, &pushee.NotificationParams{
		TemplateID:  stored.ID,
		Title:       render(t.Title, vars),
		Data:        map[string]any{"url": render(t.URL, vars)},
		ExternalIDs: ids,
	})
	if err != nil {
		return err
	}
	printNotification("sent", n)
	return nil
}

func schedule() error {
	campaign := brewly.Campaigns[0] // Happy hour
	segment, err := findSegment(campaign.Segment)
	if err != nil {
		return err
	}
	tomorrow := time.Now().UTC().AddDate(0, 0, 1).Format("2006-01-02")
	n, err := client.Notifications.Create(ctx, &pushee.NotificationParams{
		Title:     campaign.Title,
		Body:      campaign.Body,
		Data:      map[string]any{"url": campaign.URL},
		SegmentID: segment.ID,
		Schedule:  pushee.ScheduleLocal("15:00", tomorrow),
	})
	if err != nil {
		return err
	}
	printNotification("scheduled for "+tomorrow+" 15:00 local time", n)
	return nil
}

func list(limit, pages int) error {
	params := &pushee.NotificationListParams{Limit: limit}
	for i := 1; i <= pages; i++ {
		page, err := client.Notifications.List(ctx, params)
		if err != nil {
			return err
		}
		fmt.Printf("-- page %d\n", i)
		for _, n := range page.Data {
			recipients := "-"
			if n.RecipientCount != nil {
				recipients = strconv.Itoa(*n.RecipientCount)
			}
			fmt.Printf("%s  %-9s  recipients %s  sent %d  received %d  opened %d  clicked %d  %q\n",
				n.ID, n.Status, recipients, n.SentCount, n.ReceivedCount, n.OpenedCount, n.ClickedCount, n.Title)
		}
		if !page.HasMore() {
			fmt.Println("-- no more pages")
			return nil
		}
		params.Cursor = *page.NextCursor
	}
	return nil
}

func track(externalID string) error {
	u := findUser(externalID)
	first := findProduct("prod_" + u.Tags["favorite_drink"])
	if first == nil {
		first = &brewly.Products[0]
	}
	items := []*Product{first, findProduct("prod_croissant")}
	total := 0.0
	for _, p := range items {
		total += p.Price
	}
	total = math.Round(total*100) / 100
	orderID := fmt.Sprintf("ord_%d", time.Now().UnixMilli())
	res, err := client.Events.Record(ctx, []pushee.Event{{
		Name:       "order_placed",
		ExternalID: u.ExternalID,
		Properties: map[string]any{"order_id": orderID, "total": total, "items": len(items)},
		Value:      pushee.Float64(total),
	}})
	if err != nil {
		return err
	}
	fmt.Printf("order_placed %s (%.2f %s) for %s: recorded %d\n", orderID, total, brewly.App.Currency, u.ExternalID, res.Recorded)
	return nil
}

func identityHash(externalID string) error {
	fmt.Println(pushee.IdentityHash(externalID, env("PUSHEE_IDENTITY_SECRET")))
	return nil
}

func webhooks() error {
	secret := env("PUSHEE_WEBHOOK_SECRET")
	port := os.Getenv("PORT")
	if port == "" {
		port = "8787"
	}

	send := func(w http.ResponseWriter, status int, body any) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		w.WriteHeader(status)
		if body != nil {
			_ = json.NewEncoder(w).Encode(body)
		}
	}

	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodOptions {
			send(w, http.StatusNoContent, nil)
			return
		}
		if r.Method != http.MethodPost {
			send(w, http.StatusNotFound, map[string]string{"error": "POST /webhooks or POST /identity-hash"})
			return
		}
		raw, err := io.ReadAll(io.LimitReader(r.Body, 1<<20)) // the raw bytes: verify before parsing
		if err != nil {
			send(w, http.StatusBadRequest, map[string]string{"error": "unreadable body"})
			return
		}

		if r.URL.Path == "/identity-hash" {
			var in struct {
				ExternalID string `json:"external_id"`
			}
			if json.Unmarshal(raw, &in) != nil || in.ExternalID == "" {
				send(w, http.StatusUnprocessableEntity, map[string]string{"error": `Send {"external_id": "..."}`})
				return
			}
			identitySecret := os.Getenv("PUSHEE_IDENTITY_SECRET")
			if identitySecret == "" {
				send(w, http.StatusInternalServerError, map[string]string{"error": "PUSHEE_IDENTITY_SECRET is not set"})
				return
			}
			send(w, http.StatusOK, map[string]string{"hash": pushee.IdentityHash(in.ExternalID, identitySecret)})
			return
		}

		ev, err := pushee.ConstructWebhookEvent(raw, r.Header.Get("Pushee-Signature"), secret)
		if err != nil {
			fmt.Printf("%s  rejected: %v\n", now(), err)
			send(w, http.StatusBadRequest, map[string]string{"error": "invalid signature"})
			return
		}
		fmt.Printf("%s  %s  %s  %s\n", now(), ev.Type, ev.ID, summary(ev.Data))
		send(w, http.StatusNoContent, nil)
	})

	fmt.Printf("Brewly webhook receiver on http://localhost:%s (POST /webhooks, POST /identity-hash)\n", port)
	return http.ListenAndServe(":"+port, nil)
}

func cleanup() error {
	segments, err := client.Segments.List(ctx)
	if err != nil {
		return err
	}
	for _, s := range segments.Data {
		for _, b := range brewly.Segments {
			if strings.EqualFold(b.Name, s.Name) {
				if err := client.Segments.Delete(ctx, s.ID); err != nil {
					return err
				}
				fmt.Printf("segment %q deleted\n", s.Name)
			}
		}
	}
	templates, err := client.Templates.List(ctx)
	if err != nil {
		return err
	}
	for _, t := range templates {
		for _, b := range brewly.Templates {
			if strings.EqualFold(b.Name, t.Name) {
				if err := client.Templates.Delete(ctx, t.ID); err != nil {
					return err
				}
				fmt.Printf("template %q deleted\n", t.Name)
			}
		}
	}
	for _, u := range brewly.Users {
		_, err := client.Users.UpdateAliases(ctx, u.ExternalID, map[string]any{"email": nil})
		if pushee.IsNotFound(err) {
			continue
		}
		if err != nil {
			return err
		}
		fmt.Printf("user %s: alias email removed\n", u.ExternalID)
	}
	fmt.Println("Device tags stay: they belong to the devices (the mobile demos set them too).")
	return nil
}

// --- Plumbing ----------------------------------------------------------------------------------------------------

func segmentNamed(list []pushee.Segment, name string) *pushee.Segment {
	for i := range list {
		if strings.EqualFold(list[i].Name, name) {
			return &list[i]
		}
	}
	return nil
}

func templateNamed(list []pushee.Template, name string) *pushee.Template {
	for i := range list {
		if strings.EqualFold(list[i].Name, name) {
			return &list[i]
		}
	}
	return nil
}

func findSegment(name string) (*pushee.Segment, error) {
	segments, err := client.Segments.List(ctx)
	if err != nil {
		return nil, err
	}
	s := segmentNamed(segments.Data, name)
	if s == nil {
		fail("Segment %q not found. Run seed first.", name)
	}
	return s, nil
}

func summary(data json.RawMessage) string {
	var d struct {
		Notification *struct {
			Title     string `json:"title"`
			Status    string `json:"status"`
			SentCount int    `json:"sent_count"`
		} `json:"notification"`
		Subscriber *struct {
			ID         string  `json:"id"`
			ExternalID *string `json:"external_id"`
		} `json:"subscriber"`
		NotificationID string `json:"notification_id"`
		ExternalID     string `json:"external_id"`
		SubscriberID   string `json:"subscriber_id"`
	}
	_ = json.Unmarshal(data, &d)
	switch {
	case d.Notification != nil:
		return fmt.Sprintf("%q %s sent=%d", d.Notification.Title, d.Notification.Status, d.Notification.SentCount)
	case d.Subscriber != nil:
		ext := ""
		if d.Subscriber.ExternalID != nil {
			ext = *d.Subscriber.ExternalID
		}
		return "subscriber " + d.Subscriber.ID + " " + ext
	case d.NotificationID != "":
		by := d.ExternalID
		if by == "" {
			by = d.SubscriberID
		}
		return "notification " + d.NotificationID + " by " + by
	}
	s := string(data)
	if len(s) > 120 {
		s = s[:120]
	}
	return s
}

func printNotification(what string, n *pushee.Notification) {
	fmt.Printf("%s: %s (%s) %q\n", what, n.ID, n.Status, n.Title)
}

func now() string { return time.Now().UTC().Format("2006-01-02T15:04:05.000Z") }

func env(name string) string {
	v := os.Getenv(name)
	if v == "" {
		fail("%s is not set (copy .env.example to .env).", name)
	}
	return v
}

func fail(format string, args ...any) {
	fmt.Fprintf(os.Stderr, format+"\n", args...)
	os.Exit(1)
}

// loadDotenv reads KEY=value lines from .env without overriding the real environment.
func loadDotenv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		key, value, ok := strings.Cut(line, "=")
		if !ok || strings.HasPrefix(line, "#") {
			continue
		}
		key = strings.TrimSpace(key)
		if _, set := os.LookupEnv(key); !set {
			os.Setenv(key, strings.Trim(strings.TrimSpace(value), `"'`))
		}
	}
}

func atoi(s string, def int) int {
	if n, err := strconv.Atoi(s); err == nil && n > 0 {
		return n
	}
	return def
}

func main() {
	// Run from this directory (go run .): .env and ../../data/brewly.json are relative to it.
	loadDotenv(".env")
	raw, err := os.ReadFile(filepath.Join("..", "..", "data", "brewly.json"))
	if err != nil {
		fail("Cannot read ../../data/brewly.json (run from server/go): %v", err)
	}
	if err := json.Unmarshal(raw, &brewly); err != nil {
		fail("brewly.json: %v", err)
	}
	client = pushee.NewClient(os.Getenv("PUSHEE_API_KEY"))

	args := os.Args[1:]
	if len(args) == 0 || args[0] == "--help" || args[0] == "-h" || args[0] == "help" {
		fmt.Print(usage)
		return
	}
	arg := func(i int, name string) string {
		if len(args) <= i {
			fail("Usage: %s <%s>", args[0], name)
		}
		return args[i]
	}

	switch args[0] {
	case "seed":
		err = seed()
	case "send-user":
		err = sendUser(arg(1, "external_id"))
	case "send-segment":
		err = sendSegment(strings.Join(args[1:], " "))
	case "send-template":
		productID := "prod_beans_ethiopia"
		if len(args) > 1 {
			productID = args[1]
		}
		err = sendTemplate(productID)
	case "schedule":
		err = schedule()
	case "list":
		limit, pages := 5, 2
		if len(args) > 1 {
			limit = atoi(args[1], limit)
		}
		if len(args) > 2 {
			pages = atoi(args[2], pages)
		}
		err = list(limit, pages)
	case "track":
		err = track(arg(1, "external_id"))
	case "identity-hash":
		err = identityHash(arg(1, "external_id"))
	case "webhooks":
		err = webhooks()
	case "cleanup":
		err = cleanup()
	default:
		fail("Unknown command %q.\n\n%s", args[0], usage)
	}

	var apiErr *pushee.APIError
	switch {
	case errors.As(err, &apiErr):
		detail := ""
		if len(apiErr.Errors) > 0 {
			b, _ := json.Marshal(apiErr.Errors)
			detail = " " + string(b)
		}
		fail("Pushee API %d: %s%s", apiErr.StatusCode, apiErr.Message, detail)
	case err != nil:
		fail("Pushee: %v", err)
	}
}
