# From Dokploy's `deployment.all`: status and id of the newest deployment whose
# description holds $description. Nothing while there is none. CI logs are
# public, so no other field leaves the response.
[ .[] | select((.description // "") | contains($description)) ]
| sort_by(.createdAt)
| last
| values
| [.status, .deploymentId]
| @tsv
