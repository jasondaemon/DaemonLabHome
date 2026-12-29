# Running the dashboard with sample data

[Project overview](../README.md) · [Demo server](../backend/demo.py) · [Deployment](demo.yaml)

The [root Kustomization](../kustomization.yaml) packages the Python server and browser assets in two ConfigMaps. Kubernetes projects them into the same read-only directory. The example runs one non-root pod with a ClusterIP Service and a policy that denies outbound connections on clusters with NetworkPolicy enforcement. It creates no ingress, credentials or persistent volumes.

## Verify locally

From the repository root, run the tests, check the JavaScript and render the manifests. These steps require Python 3.12+, Node.js and kubectl.

```sh
python3 -m unittest discover
for file in web/*.js docs/*.js; do node --check "$file" || exit 1; done
kubectl kustomize . > /dev/null
```

## Try it in a disposable namespace

Check the current context first. Use a fresh namespace for the demo.

```sh
kubectl config current-context
kubectl create namespace home-demo
kubectl -n home-demo apply -k .
kubectl -n home-demo rollout status deployment/home-demo
kubectl -n home-demo port-forward service/home-demo 8080:8080
```

Open [the dashboard](http://127.0.0.1:8080/). Stop the port forward with Ctrl+C. To remove the example and its generated ConfigMaps, delete the dedicated namespace only if it still contains just this demo.

```sh
kubectl delete namespace home-demo
```

## Integration code

[server.py](../backend/server.py) shows how the private portal reads fixed upstream sources. It expects a trusted network, mounted inputs and an authenticated origin for owner actions. Production routing, database setup, service credentials, gateway certificate fingerprints and inventory are excluded. Keep this integration server off the public internet.

The [office policy](office-policy.yaml) illustrates how [the example roster](../backend/roster.json) determines which desk readers the portal can reach. It is separate from the sample deployment. Run `python3 scripts/sync_office.py` after editing the sample roster to regenerate it.

The browser loads [the bundled artwork](../web/hab-art.js) when Office opens. The optional [build script](../scripts/art/bundle-art.sh) checks the upstream revision, applies the drawing changes and bundles the art with the license notice.
