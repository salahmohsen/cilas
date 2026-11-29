# From Dokploy's `deployment.all`: status and id of one deployment, and the
# commit it built once its description names only that. Dokploy
# rewrites the title and description when a build ends, so once $id is known it
# selects. Until then: a description that holds $description; failing that, one
# that is exactly $rewritten, created at or after $since (UTC, to the second),
# for a build that ended before the first look. The newest of either. Nothing
# while there is none. CI logs are public, so nothing else leaves the response.
( if $id != "" then [ .[] | select(.deploymentId == $id) ]
  else
    [ .[] | select((.description // "") | contains($description)) ] as $named
    | if $named != [] then $named
      else [ .[] | select(.description == $rewritten and .createdAt[0:19] >= $since) ]
      end
  end
)
| sort_by(.createdAt)
| last
| values
| [ .status,
    .deploymentId,
    (((.description // "") | capture("^Commit: (?<hash>[0-9a-f]{7,40})$") | .hash) // "")
  ]
| @tsv
