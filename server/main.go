// PocketBase with one addition: hooks can send Web Push messages through $push.
package main

import (
	"log"
	"net"
	"net/http"
	"os"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase"
	"ganigeorgiev.com/pocketbase/pocketbase/apis"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/plugins/jsvm"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/hook"
	webpush "github.com/SherClockHolmes/webpush-go"
	"github.com/dop251/goja"
)

// Push services answer quickly. Redirects are refused, because hooks check the host beforehand.
var pushClient = &http.Client{
	Timeout: 10 * time.Second,
	CheckRedirect: func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	},
}

type pushTarget struct {
	Endpoint   string `json:"endpoint"`
	P256dh     string `json:"p256dh"`
	Auth       string `json:"auth"`
	PublicKey  string `json:"publicKey"`
	PrivateKey string `json:"privateKey"`
	Contact    string `json:"contact"`
}

// sendPush encrypts the payload for one device and returns the status of the push service.
func sendPush(target pushTarget, payload string) (int, error) {
	res, err := webpush.SendNotification([]byte(payload), &webpush.Subscription{
		Endpoint: target.Endpoint,
		Keys:     webpush.Keys{P256dh: target.P256dh, Auth: target.Auth},
	}, &webpush.Options{
		HTTPClient:      pushClient,
		Subscriber:      target.Contact,
		VAPIDPublicKey:  target.PublicKey,
		VAPIDPrivateKey: target.PrivateKey,
		TTL:             12 * 60 * 60,
	})
	if err != nil {
		return 0, err
	}
	defer res.Body.Close()
	return res.StatusCode, nil
}

func pushKeys() (map[string]string, error) {
	private, public, err := webpush.GenerateVAPIDKeys()
	return map[string]string{"publicKey": public, "privateKey": private}, err
}

// The HTTPS proxy runs on this machine. Anyone else who sends this header only wants
// to look like many different devices and get around the limit for sign-in attempts.
func dropForeignProxyHeader(r *http.Request) {
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	if ip := net.ParseIP(host); ip == nil || !ip.IsLoopback() {
		r.Header.Del("X-Forwarded-For")
	}
}

func main() {
	app := pocketbase.New()

	var hooksDir, migrationsDir, publicDir string
	flags := app.RootCmd.PersistentFlags()
	flags.StringVar(&hooksDir, "hooksDir", "", "the directory with the JS app hooks")
	flags.StringVar(&migrationsDir, "migrationsDir", "", "the directory with the migrations")
	flags.StringVar(&publicDir, "publicDir", "", "the directory with the web app")
	_ = app.RootCmd.ParseFlags(os.Args[1:])

	jsvm.MustRegister(app, jsvm.Config{
		HooksDir:      hooksDir,
		MigrationsDir: migrationsDir,
		OnInit: func(vm *goja.Runtime) {
			_ = vm.Set("$push", map[string]any{"send": sendPush, "keys": pushKeys})
		},
	})

	app.OnServe().Bind(&hook.Handler[*core.ServeEvent]{
		Func: func(e *core.ServeEvent) error {
			// Without an admin, PocketBase would open its setup page in the browser on every start.
			e.InstallerFunc = nil
			e.Router.Bind(&hook.Handler[*core.RequestEvent]{
				Id: "wgProxyHeader",
				Func: func(e *core.RequestEvent) error {
					dropForeignProxyHeader(e.Request)
					return e.Next()
				},
				Priority: -99999, // before the limits are checked
			})
			if publicDir != "" && !e.Router.HasRoute(http.MethodGet, "/{path...}") {
				e.Router.GET("/{path...}", apis.Static(os.DirFS(publicDir), true))
			}
			return e.Next()
		},
		Priority: 999, // last, so that other routes win
	})

	if err := app.Start(); err != nil {
		log.Fatal(err)
	}
}
