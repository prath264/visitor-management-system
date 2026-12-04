# Kubernetes (placeholder)

Manifests for the on-prem cluster. Not written yet.

Planned layout:

```
k8s/
├── base/            # frontend, backend, worker Deployments, Services, Ingress
├── overlays/
│   ├── dev/
│   ├── staging/
│   └── prod/
├── platform/        # CloudNativePG cluster, MinIO, Redis, Sealed Secrets/Vault,
│                    # Prometheus + Grafana + Loki
└── argocd/          # Argo CD Application definitions per environment
```

Ingress: NGINX with Acme internal TLS.
