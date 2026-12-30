# rilaq

Find and download the free 3D gun models of [rilaq.com](https://rilaq.com) from the command line.
You need [Python](https://www.python.org) 3.10 or later.

```sh
pip install rilaq
rilaq list
rilaq list shotgun
rilaq download ak-47
rilaq download mp5 spas-12 --out models
```

The first column of the list is the name to download. Each model is saved as one GLB file, such as
`ak-47.glb`. Files that are already there stay as they are.

To see a model first, download its picture:

```sh
rilaq download ak-47 --image
```

For scripts and AI agents, `rilaq list --json` prints everything about each model, with all its
animations and sockets.

## License

The code of this tool is open source under the [MIT license](https://github.com/iruizsalinas/rilaq/blob/main/cli/pypi/LICENSE).

**The gun models are not open source.** You can use them for free in your games, including commercial
ones, but you can't share or sell the models themselves. The
[rilaq license](https://rilaq.com/license) explains it.
