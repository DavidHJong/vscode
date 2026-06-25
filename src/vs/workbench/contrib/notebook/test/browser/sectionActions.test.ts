/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { mock } from '../../../../../base/test/common/mock.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { NotebookRunCellsInSection } from '../../browser/controller/sectionActions.js';
import { ICellViewModel } from '../../browser/notebookBrowser.js';
import { FoldingModel } from '../../browser/viewModel/foldingModel.js';
import { CellKind, NOTEBOOK_EDITOR_ID } from '../../common/notebookCommon.js';
import { withTestNotebook } from './testNotebookEditor.js';

suite('Notebook Section Actions', () => {

	ensureNoDisposablesAreLeakedInTestSuite();

	test('Run Cells In Section runs the active cell\'s section when invoked without menu context (e.g. via keybinding)', async function () {
		await withTestNotebook(
			[
				['# Section 1', 'markdown', CellKind.Markup, [], {}],
				['const a = 1;', 'javascript', CellKind.Code, [], {}],
				['const b = 2;', 'javascript', CellKind.Code, [], {}],
				['# Section 2', 'markdown', CellKind.Markup, [], {}],
				['const c = 3;', 'javascript', CellKind.Code, [], {}],
			],
			async (editor, viewModel, ds, accessor) => {
				// Section boundaries are derived from the folding ranges.
				const foldingModel = ds.add(new FoldingModel());
				foldingModel.attachViewModel(viewModel);
				viewModel.updateFoldingRanges(foldingModel.regions);

				// Simulate a code cell inside "Section 1" being the active cell of the focused editor.
				const activeCell = viewModel.cellAt(1)!;
				let executedCells: ICellViewModel[] | undefined;
				const testEditor = editor as any;
				testEditor.getActiveCell = () => activeCell;
				testEditor.getSelectionViewModels = () => [activeCell];
				testEditor.getContribution = () => ({ recompute() { } });
				testEditor.executeNotebookCells = (cells: Iterable<ICellViewModel>) => {
					executedCells = Array.from(cells);
					return Promise.resolve();
				};

				accessor.stub(IEditorService, new class extends mock<IEditorService>() {
					override get activeEditorPane() {
						return { getId: () => NOTEBOOK_EDITOR_ID, getControl: () => editor } as any;
					}
				});

				// No menu context is passed - this is the keybinding / command palette path.
				await new NotebookRunCellsInSection().run(accessor, undefined);

				assert.ok(executedCells, 'the command should execute cells via the active editor fallback');
				assert.deepStrictEqual(
					executedCells!.map(cell => cell.getText()),
					['# Section 1', 'const a = 1;', 'const b = 2;'],
					'the whole section containing the active cell should be executed'
				);
			}
		);
	});

	test('Run Cells In Section does nothing when there is no active notebook editor', async function () {
		await withTestNotebook(
			[
				['# Section 1', 'markdown', CellKind.Markup, [], {}],
				['const a = 1;', 'javascript', CellKind.Code, [], {}],
			],
			async (editor, _viewModel, _ds, accessor) => {
				let executed = false;
				(editor as any).executeNotebookCells = () => { executed = true; return Promise.resolve(); };

				accessor.stub(IEditorService, new class extends mock<IEditorService>() {
					override get activeEditorPane() {
						return undefined;
					}
				});

				await new NotebookRunCellsInSection().run(accessor, undefined);

				assert.strictEqual(executed, false, 'the command should bail out instead of throwing when no notebook is focused');
			}
		);
	});
});
