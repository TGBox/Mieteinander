package main

import (
	"net/http/httptest"
	"testing"
)

func TestOnlyTheLocalProxyNamesTheDevice(t *testing.T) {
	for address, want := range map[string]string{
		"127.0.0.1:5000":    "100.64.0.1",
		"[::1]:5000":        "100.64.0.1",
		"172.18.0.1:5000":   "",
		"192.168.1.20:5000": "",
		"broken":            "",
	} {
		r := httptest.NewRequest("GET", "/", nil)
		r.RemoteAddr = address
		r.Header.Set("X-Forwarded-For", "100.64.0.1")
		dropForeignProxyHeader(r)
		if got := r.Header.Get("X-Forwarded-For"); got != want {
			t.Errorf("%s: got %q, want %q", address, got, want)
		}
	}
}
