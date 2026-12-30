package main

import (
	"bufio"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"
)

const serverVersion = "1.0.1"

func main() {
	httpAddr := flag.String("http", "", "Run Streamable HTTP MCP + OpenAPI REST server on addr (e.g. :8080); default is stdio MCP")
	ratePerMin := flag.Int("rate-limit", 120, "Max HTTP requests per minute per IP (0 disables)")
	trustProxy := flag.Bool("trust-proxy", false, "Trust X-Forwarded-For header for rate limiting behind a reverse proxy")
	publicURL := flag.String("public-url", "", "Optional public base URL for /openapi.json servers entry")
	showVersion := flag.Bool("version", false, "Print version and exit")
	flag.Parse()

	if *showVersion {
		fmt.Printf("whist-mcp %s\n", serverVersion)
		return
	}

	rawKey := os.Getenv("WHIST_TOKEN_KEY")
	if *httpAddr != "" && strings.TrimSpace(rawKey) == "" {
		log.Printf("WARNING: WHIST_TOKEN_KEY is unset; generating ephemeral per-process token key (tokens will expire on restart)")
	}
	key, err := deriveTokenKeyE(rawKey)
	if err != nil {
		log.Fatalf("token key initialization failed: %v", err)
	}
	srv := NewServer(key)

	if *httpAddr != "" {
		handler := srv.HTTPHandlerWithOptions(HTTPOptions{
			RateLimitPerMin: *ratePerMin,
			TrustProxy:      *trustProxy,
			PublicURL:       strings.TrimRight(strings.TrimSpace(*publicURL), "/"),
		})
		httpSrv := &http.Server{
			Addr:              *httpAddr,
			Handler:           handler,
			ReadHeaderTimeout: 10 * time.Second,
			ReadTimeout:       20 * time.Second,
			WriteTimeout:      30 * time.Second,
			IdleTimeout:       60 * time.Second,
		}

		ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
		defer stop()

		go func() {
			<-ctx.Done()
			shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
			defer cancel()
			if err := httpSrv.Shutdown(shutdownCtx); err != nil {
				log.Printf("graceful shutdown error: %v", err)
			}
		}()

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
	key, err := deriveTokenKeyE(raw)
	if err != nil {
		panic(err)
	}
	return key
}

func deriveTokenKeyE(raw string) ([]byte, error) {
	if strings.TrimSpace(raw) != "" {
		sum := sha256.Sum256([]byte(raw))
		return sum[:], nil
	}
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return nil, fmt.Errorf("crypto/rand failure: %w", err)
	}
	return b, nil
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
