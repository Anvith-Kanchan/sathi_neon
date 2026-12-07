# Branch-specific mobile CI

The workflow exists only on `feature/clearsign-mobile-app`, and push triggers are restricted to that branch. Manual dispatch is supported when the workflow is visible to the GitHub Actions UI.

A workflow file added only on a feature branch is not assumed to execute for pull requests targeting a default branch whose workflow definition comes from the base branch. Run it by pushing to this feature branch or dispatching it while selecting this branch. Do not modify the existing web workflow on master.

Simulator/emulator builds are not physical camera tests. Native camera and MediaPipe hardware validation remains a documented manual gate.
