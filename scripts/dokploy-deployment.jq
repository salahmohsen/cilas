# From Dokploy's `deployment.all`: status and id of one deployment. While $id is
# empty, the newest one whose description holds $description; after that, the one
# with that id, as Dokploy rewrites the title and description when the build
# ends. Nothing while there is none. CI logs are public, so no other field
# leaves the response.
[ .[]
  | select(
      if $id == "" then (.description // "") | contains($description)
      else .deploymentId == $id
      end
    )
]
| sort_by(.createdAt)
| last
| values
| [.status, .deploymentId]
| @tsv
