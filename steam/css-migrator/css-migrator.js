const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');

async function run() {
  const [mappingUrl, sourcePath, outputPath, compact] = process.argv.slice(2);

  if (!mappingUrl || !sourcePath || !outputPath) {
    console.error(
      'Please provide at least three arguments: mapping_url, source_path, output_path, compact',
    );
    return;
  }

  try {
    const mappingData = await fetchMappingData(mappingUrl);
    const files = await fs.readdir(sourcePath);

    for (const fileName of files) {
      if (fileName.endsWith('.css')) {
        await processFile(
          mappingData,
          sourcePath,
          outputPath,
          compact,
          fileName,
        );
      }
    }
  } catch (error) {
    console.error(`Error: ${error}`);
  }
}

async function fetchMappingData(mappingUrl) {
  try {
    const response = await axios.get(mappingUrl);
    return response.data;
  } catch (error) {
    throw new Error(`Error fetching mapping data: ${error}`);
  }
}

async function processFile(
  remoteMapping,
  sourcePath,
  outputPath,
  compact,
  fileName,
) {
  const localMappingPath = path.join(__dirname, 'mappings.json');
  const sourceFilePath = path.join(sourcePath, fileName);
  const outputFilePath = path.join(outputPath, fileName);

  try {
    let fileContents = await fs.readFile(sourceFilePath, 'utf8');
    const localMapping = Object.fromEntries(
      Object.entries(
        JSON.parse(await fs.readFile(localMappingPath, 'utf8')),
      ).map(([replacement, children]) => [
        replacement,
        [...children.filter((child) => child !== replacement), replacement],
      ]),
    );

    fileContents = replaceSelectors(fileContents, localMapping);
    fileContents = replaceSelectors(fileContents, remoteMapping);

    if (compact) {
      fileContents = fileContents
        .replace(/\/\*[\s\S]*?\*\//gm, '')
        .replace(/\n+/g, '\n');
    }

    await fs.writeFile(outputFilePath, fileContents, 'utf8');
    console.log(
      `Replaced CSS selectors [${sourceFilePath} > ${outputFilePath}]`,
    );
  } catch (error) {
    console.error(`Error processing file [${sourceFilePath}]: ${error}`);
  }
}

function replaceSelectors(content, mappingData) {
  for (const [, children] of Object.entries(mappingData)) {
    const replacement = `.${children[children.length - 1]}`;

    for (let i = 0; i < children.length - 1; i++) {
      const child = children[i];

      if (child) {
        const pattern = `(?:\\[class(?:\\*|\\^)?=(?:'|")|\\.)${escapeRegex(
          child,
        )}\\b(?:(?:'|")\\])?`;

        content = content.replace(new RegExp(pattern, 'g'), replacement);
      }
    }
  }

  return content;
}

function escapeRegex(string) {
  return string.replace(/[/\-\\^$*+?.()|[\]{}]/g, '\\$&');
}

run();
