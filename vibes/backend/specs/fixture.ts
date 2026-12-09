// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. The pattern is his:
// > 09-Dec-2026 you load data from a json file as if it were an argument object and the proto has the name of the file and a hash of the contents
// > 09-Dec-2026 it will look like load_diagram(diagram_fixture: filepath, hash: the_hash). and tests which want to start with complex state use that. you can also do the same pattern at smaller granularity eg load_element(path,hash)
// > 04-Dec-2026 [proc2 RULINGS.md] […] this means a replay fails if you are trying to replay the wrong file, and therefore we are still guaranteed to replay deterministically if we have the fixture […]
// claude: his words do not say who reads the file and checks the hash, or what a mismatch gives. claude's calls: this module does both, the hash is sha256, and a mismatch is a BugNotif (vibes/DESIGN_CALLS.md)
// note: the core cut of full/specs/fixture.ts: the protos of later increments (+inc1..4 there) are left out, and a sentence here that says "since +incN" is not for now

/**** Fixture ****/
/* .description: reads a JSON file as though its content had been passed as an argument. A proto that loads data takes the file's path and a hash of its content, not the content: the line in a log or a test stays short, and the hash pins what the file must hold, so the same call always gives the same value or no value at all. It is the only module that reads the disk, the wrapper of node's fs and crypto. No state, ylds only. */

/*** datashapes ***/
type Path = string;     // absolute, or relative to the working directory of the process (ceb does not change it: tests are run from the CE's root and name "fixtures/two_snapshots.json"). "~" is not expanded. The web server always passes absolute paths
type Sha256 = string;   // the sha256 of the file's bytes, 64 hex characters: what `sha256sum <file>` prints

/*** protos ***/
interface _interface {

    read(path: Path, hash: Sha256): unknown;
    /* .returns: the JSON value in the file at <path> */
    /* .details: deterministic for its arguments: the content is pinned by <hash>, so two calls that answer give the same value. Who calls with the hash of another content has the wrong fixture: a bug in the caller, or a replay next to a file that has changed since */
    /* .errors: no file at <path> ("fixture <path>: no such file"); the sha256 of its bytes is not <hash> ("fixture <path>: hash is <the first 12 characters of the file's>, expected <the first 12 of <hash>>"); its content is not JSON ("fixture <path>: not JSON"). <path> in these is as it was given */

}
