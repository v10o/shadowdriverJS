const fs = require('fs');
const readline = require('readline');
const { exec } = require('child_process');
const chalk = require('chalk');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

// Function to create a project folder and files with content
function createProjectFolder(projectName) {
    const projectPath = `./${projectName}`;

    // Create the project folder in the current directory
    fs.mkdirSync(projectPath);
    fs.mkdirSync(`${projectPath}/e2e`);

    // Create files with content
    const fileContents = {
        'yolo.conf.js': 'module.exports = {};',
        'package.json': '{ "name": ' + JSON.stringify(projectName) + ', "version": "1.0.0", "description": "shadowdriverJS testing library, build on top webdriverJS. Built with the respect of ProtractorJS", "main": "", "scripts": { "shadow": "node ./node_modules/shadowdriverjs/shadow.js" }, "author": "", "license": "ISC" }',
        'jsconfig.json': '{ "compilerOptions": { "target": "ES6" } }'
    };

    const e2eSampleSpec = "describe('Sample Test Suite', async function () {\n" +
        "\n" +
        "    it('should perform a sample test case', async function () {\n" +
        "        await browserManager.get(baseURL);\n" +
        "        await browserManager.sleep(3000);\n" +
        "        await element(by.xpath('//*[@title=\"Search\"]')).sendKeys(\"Hello\");\n" +
        "        await browserManager.sleep(3000);\n" +
        "        await element(by.xpath('//*[@title=\"Search\"]')).clear();\n" +
        "        await element(by.xpath('//*[@title=\"Search\"]')).sendKeys(\"tor mare chudi\")\n" +
        "        await browserManager.sleep(3000);\n" +
        "        const windows = await browserManager.getAllWindowHandles();\n" +
        "        if(windows.length > 2){\n" +
        "            console.info(\"Many windows found\");\n" +
        "        } else {\n" +
        "            console.info(\"No window is here only one\");\n" +
        "        }\n" +
        "        await browserManager.quit();\n" +
        "    });\n" +
        "});\n"

    for (const fileName in fileContents) {
        fs.writeFileSync(`${projectPath}/${fileName}`, fileContents[fileName]);
    }
    fs.writeFileSync(`${projectPath}/e2e/sample.spec.js`, e2eSampleSpec);
    console.log(chalk.green(`Project folder "${projectName}" created with files and content in the current directory.`));
}

// The name becomes a directory name and part of the generated package.json,
// so it is limited to characters that are safe in both
const PROJECT_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;

rl.question('Enter the project name: ', (projectName) => {
    const name = String(projectName).trim();
    if (!PROJECT_NAME_PATTERN.test(name)) {
        console.error(chalk.red('Invalid project name. Use letters, numbers, "-", "_" or "." and start with a letter or number.'));
        rl.close();
        return;
    }
    createProjectFolder(name);
    rl.question('Do you want to run "npm install"? (yes/no): ', (answer) => {
        // Run only when explicitly confirmed
        if (['yes', 'y'].includes(String(answer).trim().toLowerCase())) {
            exec('npm install', (error, stdout, stderr) => {
                if (error) {
                    console.error(chalk.red(`Error running npm install: ${error}`));
                } else {
                    console.log(chalk.green(stdout));
                    console.log(chalk.bgCyan('Developer of this library is looking for a good job, github@noodlescripter, hamim.alam.personal@gmail.com, hamimalam@outlook.com'));
                    console.log(chalk.bgCyan('Thank you for installing @shadowdriverJS 1.0.0 BETA, Happy Coding..........'));
                }
                rl.close();
            });
        } else {
            console.log(chalk.bgBlue('Skipping npm install. Help yourself by doing it manually!!!!'));
            rl.close();
        }
    });
});
