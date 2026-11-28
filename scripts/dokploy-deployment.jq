# From Dokploy's `deployment.all`: status and id of the newest deployment of
# commit $sha created at or after $since (UTC, to the second). Nothing while
# there is none. CI logs are public, so no other field leaves the response.
[ .[]
  | select((.description // "") | contains("Commit: " + $sha))
  | select(.createdAt[0:19] >= $since)
]
| sort_by(.createdAt)
| last
| values
| [.status, .deploymentId]
| @tsv
