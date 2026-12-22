#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CERT_DIR="$ROOT_DIR/certs"
mkdir -p "$CERT_DIR"

openssl ecparam -name prime256v1 -genkey -noout -out "$CERT_DIR/ca.key"
openssl req -x509 -new -key "$CERT_DIR/ca.key" -sha256 -days 30 \
  -subj "/CN=BloodLocalCA" \
  -addext "basicConstraints=critical,CA:TRUE" \
  -addext "keyUsage=critical,keyCertSign,cRLSign" \
  -out "$CERT_DIR/ca.crt"

openssl ecparam -name prime256v1 -genkey -noout -out "$CERT_DIR/server.key"
openssl req -new -key "$CERT_DIR/server.key" -subj "/CN=localhost" -out "$CERT_DIR/server.csr"

cat > "$CERT_DIR/ext.cnf" <<'EOF'
authorityKeyIdentifier=keyid,issuer
basicConstraints=CA:FALSE
keyUsage=digitalSignature
extendedKeyUsage=serverAuth
subjectAltName=DNS:localhost,IP:127.0.0.1
EOF

openssl x509 -req -in "$CERT_DIR/server.csr" \
  -CA "$CERT_DIR/ca.crt" -CAkey "$CERT_DIR/ca.key" -CAcreateserial \
  -out "$CERT_DIR/server.crt" -days 30 -sha256 -extfile "$CERT_DIR/ext.cnf"

echo "Generated local CA and localhost TLS certificates in $CERT_DIR"
