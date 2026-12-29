package main

import (
	"bufio"
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"time"
)

const serverVersion = "1.0.0"

func main() {
	httpAddr := flag.String("http", "", "Run Streamable HTTP MCP + OpenAPI REST server on addr (e.g. :8080); default is stdio MCP")
	ratePerMin := flag.Int("rate-limit", 120, "Max HTTP requests per minute per IP (0 disables)")
	showVersion := flag.Bool("version", false, "Print version and exit")
	flag.Parse()

	if *showVersion {
		fmt.Printf("whist-mcp %s\n", serverVersion)
		return
	}

	key := deriveTokenKey(os.Getenv("WHIST_TOKEN_KEY"))
	srv := NewServer(key)

	if *httpAddr != "" {
		handler := srv.HTTPHandler(*ratePerMin)
		httpSrv := &http.Server{
			Addr:              *httpAddr,
			Handler:           handler,
			ReadHeaderTimeout: 10 * time.Second,
			ReadTimeout:       20 * time.Second,
			WriteTimeout:      30 * time.Second,
			IdleTimeout:       60 * time.Second,
		}
		log.Printf("whist-mcp %s listening on %s (POST /mcp, GET /openapi.json, GET /healthz)", serverVersion, *httpAddr)
		if err := httpSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("http server error: %v", err)
		}
		return
	}

	if err := runStdio(srv, os.Stdin, os.Stdout); err != nil {
		log.Fatalf("stdio error: %v", err)
	}
}

func deriveTokenKey(raw string) []byte {
	if strings.TrimSpace(raw) != "" {
		sum := sha256.Sum256([]byte(raw))
		return sum[:]
	}
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		sum := sha256.Sum256([]byte(fmt.Sprintf("whist-fallback-%d", time.Now().UnixNano())))
		return sum[:]
	}
	return b
}

func runStdio(srv *Server, in io.Reader, out io.Writer) error {
	scanner := bufio.NewScanner(in)
	scanner.Buffer(make([]byte, 64*1024), 4*1024*1024)
	enc := json.NewEncoder(out)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		resp := srv.HandleRPC([]byte(line))
		if resp == nil {
			continue // Notification requires no response
		}
		if err := enc.Encode(resp); err != nil {
			return err
		}
	}
	return scanner.Err()
}
